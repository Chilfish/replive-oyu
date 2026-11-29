# 前端实现细节

> 建议直接新建工程或清空现有 `src/`。旧实现是单房间 demo，数据模型与归档不一致，仅保留「日期分组、搜索、统计、水印」这些产品观察。

## 1. 路由与页面

```
/                        RoomsPage（1 个房间时自动跳转）
/r/:roomId               RoomPage（时间线，核心）
/r/:roomId/stats         StatsPage
/r/:roomId/media         MediaPage
/about                   AboutPage
*                        NotFound
```

查询参数：

- `?m=<messageId>` 定位并高亮消息。
- `?d=YYYY-MM-DD` 定位日期。
- `?q=<keyword>` 打开搜索并预填。

路由选择：页面少时 React Router 7 足够；若想要类型安全与搜索参数校验，用 TanStack Router。二选一，不要两套都装。

## 2. 组件树

```
<AppShell>
  <Header room={room} onOpenSearch />
  <RoomPage>
    <Timeline
      messages groupedRows
      <StickyDateHeader />
      <VirtualRow>
        <MessageRow>
          <Avatar /> <MessageBubble> text | <ImageThumb/> | <VideoThumb/> </MessageBubble>
        </MessageRow>
      </VirtualRow>
    </Timeline>
    <JumpToDateButton />
    <SearchPanel />        // 覆盖层/抽屉
    <MediaLightbox />      // 全局单例
  </RoomPage>
</AppShell>
```

复用现有 `components/ui/*`（Dialog、Popover、ScrollArea、Button、Input、Skeleton）。

## 3. 时间线（最核心）

### 3.1 数据准备

```ts
const jstDate = (iso: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));

// 把消息摊平成「日期行 + 消息行」
type Row = { kind: "date"; date: string; index: number } | { kind: "message"; message: Message; firstOfGroup: boolean };
const rows = buildRows(messages); // 纯函数，可单测
```

规则：

- 同一 JST 日期只出现一个日期行。
- 连续同一 `senderId` 且间隔 < 5 分钟：不重复头像/昵称（`firstOfGroup=false`）。
- `unknown` 类型渲染占位文本，同时在开发模式打印原始对象。

### 3.2 虚拟化

- `@tanstack/react-virtual`，`estimateSize`：文本按行数估算（`Math.ceil(text.length / 28) * 24 + padding`），图片给固定宽高比占位（从 `variants` 无法拿到尺寸时用 4:3 占位）。
- `overscan: 8`；日期行 `sticky top-0 z-10`，用 CSS `position: sticky` 或虚拟化内的 sticky 实现。
- 初始滚动：`scrollToIndex(rows.length - 1, { align: "end" })`，在 `useLayoutEffect` 中执行，避免闪动。
- 跳转日期：根据 `days.json` 找到消息索引，再换算到 rows 索引。
- 消息锚点：`id={`m-${message.id}`}`；定位后 `highlight` class 2 秒。

### 3.3 文本与媒体

- 文本纯文本渲染，`white-space: pre-wrap; overflow-wrap: anywhere;`。
- URL 识别：正则 `/(https?:\/\/[^\s]+)/g` 拆分，生成 `<a rel="noopener noreferrer" target="_blank">`。
- 图片：`<img src={mediaUrl(m, 'w400')} srcSet="... 400w, ... 1600w" sizes="(max-width: 640px) 60vw, 360px" loading="lazy" decoding="async" width height>`。
- 图片点击：打开 Lightbox，加载 `w1600`；支持左右切换同类型媒体、缩放（CSS transform）、关闭（Esc/点击遮罩/下滑）。
- 视频：占位图 + 播放图标；点击后才设置 `src`，`preload="none"`、`playsInline`、`controls`。

## 4. 搜索结果与跳转

```ts
function search(messages: Message[], q: string) {
  const needle = q.trim().toLowerCase();
  if (!needle) return [];
  return messages.filter((m) => (m.text ?? "").toLowerCase().includes(needle));
}
```

- 1524 条全量过滤即时完成；无需 debounce（可加 80ms 防抖）。
- 高亮：把命中文本按 needle 切片，用 `<mark>` 包裹；注意保留原始大小写。
- 结果项显示：日期 + 时间 + 前后文摘要；点击后关闭搜索、滚动到消息、高亮。
- 无结果时提示可尝试的类型筛选（P1：仅图片/仅视频）。
- `Ctrl/Cmd+F` 拦截默认行为打开面板；`Esc` 关闭。

## 5. 状态管理

```ts
// stores/archive-store.ts
interface ArchiveState {
  status: "idle" | "loading" | "ready" | "error";
  manifest?: Manifest;
  rooms: Room[];
  users: Map<string, User>;
  stats?: Stats;
  messagesByRoom: Map<string, Message[]>;
  loadCore(): Promise<void>;
  loadRoom(roomId: string): Promise<void>;
}
```

```ts
// stores/ui-store.ts
interface UiState {
  searchOpen: boolean;
  searchQuery: string;
  lightbox?: { messageId: string };
  noticeDismissed: boolean;
  theme: "system" | "light" | "dark";
}
```

原则：服务端数据放 archive-store（加载一次），纯 UI 放 ui-store；避免把派生数据（分组、过滤结果）塞进 store，用 selector/`useMemo`。

## 6. 数据加载与缓存（实现参考）

```ts
// features/archive/client.ts
const BASE = import.meta.env.VITE_ARCHIVE_BASE; // https://data.example.com/archive

async function getJson<T>(path: string, cache = "default"): Promise<T> {
  const res = await fetch(`${BASE}/${path}`, { cache });
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

export async function loadCore() {
  const manifest = await getJson<Manifest>("v1/manifest.json"); // 短缓存
  const cached = await idbGet("core");
  if (cached?.datasetVersion === manifest.datasetVersion) return cached;
  const [rooms, users, oshis, stats, media] = await Promise.all([
    getJson("v1/rooms.json"),
    getJson("v1/users.json"),
    getJson("v1/oshis.json"),
    getJson("v1/stats.json"),
    getJson("v1/media.json"),
  ]);
  const core = { datasetVersion: manifest.datasetVersion, manifest, rooms, users, oshis, stats, media };
  await idbSet("core", core);
  return core;
}
```

要点：

- `manifest` 永远走网络（`cache: "no-cache"` 或 `max-age=300` 已够）。
- 其它 JSON 使用浏览器 HTTP 缓存 + IndexedDB 兜底。
- 切换 `datasetVersion` 时清理旧的 `rooms` 缓存。
- 不要一次性把 `media.json` 下载两次：core 里带一份即可。

## 7. 视觉与交互规范

- 设计 token：背景 `--bg`、表面 `--surface`、边框 `--border`、主色取艺人主题色（珊瑚/暖橙）；所有颜色走 CSS 变量，明暗两套。
- 圆角：消息气泡 16px，按钮 10px；阴影最多一层轻阴影。避免「大圆角+大阴影」。
- 布局：移动端全宽，桌面端内容列 `max-width: 720px` 居中；header 与输入区吸顶/吸底。
- 信息密度：默认显示时间 + 头像 + 内容；日期/类型通过分隔和图标分层，不删除信息。
- 动效：仅用于状态切换（搜索面板、lightbox），`prefers-reduced-motion` 时关闭。
- 字体：系统字体栈 + `Noto Sans JP`（可选，按需子集化）；正文 15–16px，行高 1.7。
- 水印/声明：底部固定一行轻量文字「非官方存档 · 内容版权归原作者」，不遮挡内容。

## 8. 错误与边界

| 场景 | 处理 |
| --- | --- |
| manifest 加载失败 | 全屏错误页 + 重试 + 说明 |
| 房间消息 404 | 空状态「该房间数据不存在」+ 返回列表 |
| 媒体 404 | 占位图 + 「原始媒体已失效」；不弹错误 |
| 无网络且无缓存 | 离线提示页 + 已缓存房间列表 |
| 数据版本不匹配 | 后台更新并提示「已更新到新版本」 |
| 超长文本/URL | 自动换行、链接截断显示 |

## 9. SEO 与分享

- `/about` 与房间页设置 `<title>`：`西尾夕香 聊天记录 · Replive Archive`。
- `<meta name="description">`：条数、时间范围、只读声明。
- `robots.txt`：`User-agent: * / Disallow: /`（如不希望被索引）。
- OG 图：可用一张静态海报；无需为每条消息生成。
- 深链必须可用：`?m=` / `?d=` 在直接打开时也能定位（等待数据加载后执行）。

## 10. 测试策略

- 纯函数单测（Vitest）：`buildRows`、`search`、JST 日期、URL 解析、媒体 variants 回退。
- 组件测试：MessageRow 三种类型渲染、Lightbox 键盘关闭、SearchPanel 高亮。
- 数据契约测试：用 Zod 校验 `manifest/rooms/users/messages/media`，CI 中对 `data/archive/v1` 跑一遍。
- E2E（Playwright）：首屏加载、搜索跳转、图片打开、离线（`context.setOffline`）。
- 性能：Lighthouse CI，断言 Performance ≥ 90、CLS < 0.1。

## 11. 任务拆分（建议顺序）

1. 工程初始化：Vite + TS + Tailwind + 路由 + 目录骨架。
2. `ArchiveClient` + Zod schema + IndexedDB 缓存。
3. 时间线 MVP：分组、虚拟列表、文本/图片/视频渲染。
4. 搜索 + 日期跳转 + 消息锚点。
5. 资料卡 + 统计页 + 媒体画廊。
6. 离线/PWA + 「缓存全部图片」。
7. 视觉打磨、响应式、无障碍、Lighthouse。
8. 部署 R2/Pages、深链检查、交接文档。

每个阶段都可用真实数据验证；不要等 UI 全部完成才接数据。
