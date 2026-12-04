# 系统架构 · Replive 归档站

## 1. 总体结构

```
                     构建期（本地，一次性）                         运行期（全静态）
┌──────────────────────────────────────────────┐      ┌───────────────────────────────────┐
│ data/dump/<ts>/           原始抓取           │      │  Cloudflare Pages（SPA）           │
│        │                                     │      │   /           房间列表             │
│        ├─ pipeline/build-dataset.ts          │      │   /r/:id      时间线               │
│        │      → data/archive/v1/*.json       │      │   /r/:id/stats  /media  /about     │
│        │                                     │      │        │  fetch (JSON/WebP/MP4)   │
│        ├─ pipeline/fetch-media.ts            │      │        ▼                          │
│        │      → media-originals（master）     │      │  Cloudflare R2（公开读）           │
│        │                                     │      │   /archive/v1/manifest.json        │
│        ├─ pipeline/optimize-media.ts         │      │   /archive/v1/rooms/...            │
│        │      → media-public（WebP/720p）     │      │   /archive/media/<key>-*.webp      │
│        │                                     │      │   /archive/media/<key>-720.mp4     │
│        └─ pipeline/prepare-publish.ts        │      └───────────────────────────────────┘
│               → upload-manifest.json         │                    ▲
└──────────────────────────────────────────────┘                    │
                                                    浏览器端：HTTP 缓存 / IndexedDB / Cache Storage
```

运行期没有后端、没有数据库、没有鉴权。所有数据是不可变的静态对象，靠 CDN 与浏览器缓存。

## 2. 技术选型

| 层 | 选择 | 说明 |
| --- | --- | --- |
| 构建 | Vite 7 + TypeScript | 现有仓库已是 Vite，迁移成本低；构建快 |
| UI | React 19 | 生态与现有仓库一致 |
| 路由 | TanStack Router（或 React Router 7） | 需要可分享深链、类型安全路由；若只 4 个页面，React Router 足够 |
| 样式 | Tailwind CSS v4 + 语义化 design token | 沿用仓库现有 Tailwind 配置；按 Apple HIG 做亮度分层 |
| 组件 | base-ui/shadcn 现有 primitives | 复用 `components/ui/*`，不要手搓 Dialog/ScrollArea |
| 状态 | Zustand（每个域一个 store） | 数据只读，无需复杂缓存库 |
| 列表 | @tanstack/react-virtual | 1463 条消息必须虚拟化；支持动态高度 |
| 数据校验 | Zod | 运行时校验 manifest/数据集，防止版本漂移 |
| 本地存储 | IndexedDB（idb 或 idb-keyval） | 存数据集 JSON（约 1 MB）与偏好 |
| 离线 | vite-plugin-pwa / Workbox | 预缓存 app shell 与核心数据；媒体按需缓存 |
| 图标 | lucide-react | 现有仓库已用 |

不引入：Next.js/SSR（无 SEO 强需求时可预渲染）、数据库、服务端函数、GraphQL、状态管理框架之外的请求库。

## 3. 前端模块划分

```
src/
  app/
    router.tsx             路由与页面壳
    providers.tsx          query/theme/i18n provider（按需）
  pages/
    RoomsPage.tsx
    RoomPage.tsx           时间线
    StatsPage.tsx
    MediaPage.tsx
    AboutPage.tsx
  features/
    archive/
      client.ts            ArchiveClient：manifest、按房间加载、媒体 URL 解析
      schema.ts            Zod schema（镜像 03_data-model.md）
      repository.ts        数据集缓存（IndexedDB）+ 内存缓存
      types.ts
    timeline/
      group.ts             消息按 JST 日期分组
      Timeline.tsx         虚拟列表 + 吸顶日期
      MessageRow.tsx
      DateSeparator.tsx
    search/
      useSearch.ts         子串匹配 + 结果索引
      SearchPanel.tsx
    media/
      Lightbox.tsx
      VideoPlayer.tsx
      MediaGrid.tsx
    stats/
      charts.ts            柱状/热力图的纯函数
  components/ui/           现有 shadcn 组件
  lib/
    time.ts                JST 格式化
    url.ts                 URL 识别
  stores/
    archive-store.ts
    ui-store.ts
```

## 4. 数据访问层（关键设计）

目标：页面组件不直接 `fetch`，统一走 `ArchiveClient`，便于缓存、重试、版本校验和离线。

```ts
// archive/client.ts 伪代码
class ArchiveClient {
  constructor(private baseUrl: string) {}

  async loadManifest(): Promise<Manifest>          // /v1/manifest.json，5 分钟 HTTP 缓存
  async loadRooms(): Promise<Room[]>
  async loadUsers(): Promise<User[]>
  async loadStats(): Promise<Stats>
  async loadRoomMessages(roomId: string): Promise<Message[]>   // 带 IndexedDB 缓存
  mediaUrl(entry, variant): string                 // 由 media.json 的 variants 拼出 R2 URL
}
```

加载时序：

1. 应用启动：并行请求 `manifest.json`、`rooms.json`、`users.json`、`stats.json`（合计约 20 KB gzip）。
2. 进入房间：请求 `rooms/<id>/messages.json`（132 KB gzip）与 `days.json`（<1 KB）。
3. 渲染：先分组、再虚拟化；图片进入视口才加载缩略图。
4. 点开图片/视频：按需加载 `-1600.webp` / `-720.mp4`。
5. 二次访问：优先 IndexedDB（按 `datasetVersion` 命中），后台用 HTTP 缓存校验 manifest。

失败策略：

- manifest 失败 → 显示错误页与重试；不渲染空时间线。
- 消息加载失败 → 保留骨架屏 + 重试按钮。
- 媒体失败 → 占位图，不阻塞列表。

## 5. 缓存三层

| 层 | 内容 | 策略 |
| --- | --- | --- |
| HTTP | 全部 R2 对象 | `immutable, max-age=31536000`；`manifest.json` 用 `max-age=300` |
| IndexedDB | 数据集 JSON、偏好、已读位置 | key = `datasetVersion`，版本变化时清理旧键 |
| Cache Storage | 图片/视频（可选） | 用户点「缓存全部图片」或看过的媒体写缓存；LRU 上限可配置 |

## 6. 渲染策略

- SPA + 客户端渲染。理由：时间线交互重、数据量小，SSR 收益低；纯静态部署最简单。
- 首页与 `/about` 可做构建期预渲染（`vite-plugin-ssg` 或路由级 `prerender`）以改善首屏与分享卡片；非必须。
- 动态 `<title>`/`<meta>`：进入房间时更新（房间名、消息数、时间范围）。
- 不做服务端搜索；搜索在内存完成。

## 7. 安全与合规

- R2 桶建议**只读公开**，只放站点数据；不存放任何写凭证。
- 若不想公开：用 Cloudflare Access / 签名 URL；但会显著增加复杂度，当前场景建议公开 + 不索引（`robots.txt`/`noindex`）。
- 前端无用户输入落库、无 XSS 注入点：消息文本按纯文本渲染（禁止 `dangerouslySetInnerHTML`），URL 白名单仅 `http/https`。
- CORS：R2 自定义域配置 `Access-Control-Allow-Origin` 为站点域名（若与站点同域则不需要）。
- 媒体版权与下架：`/about` 提供来源说明与联系方式。

## 8. 可观测性

- 无后端日志。前端可选上报：首次加载耗时、数据体积、媒体失败率（可用 Cloudflare Web Analytics，无 cookie）。
- 构建期写入 `manifest.json` 的 counts 与 sha256，可用于线上自检（页面「数据版本」footer 显示 `datasetVersion`）。

## 9. 为什么不用其它方案

| 方案 | 否决原因 |
| --- | --- |
| Next.js SSR/ISR | 无动态内容；增加托管复杂度与成本 |
| 后端 API + 数据库 | 只读、数据量小；完全没必要 |
| 把 392 MB 原图直接放上去 | 单张 3 MB，移动端不可接受；且浪费带宽 |
| 单文件巨型 JSON（含 base64 媒体） | 首屏拉不动，缓存粒度差 |
| 客户端预建全文索引 | 1463 条消息直接过滤就够快；索引反而增加体积与复杂度 |
