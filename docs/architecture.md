# 架构

## 形态

静态站点。构建期预渲染 `/` 与 `/about`，其余路径由 `build/client/__spa-fallback.html` 承接。
运行时没有服务器、数据库与鉴权，页面所需数据全部由浏览器从 R2 拉取。

站点面向公众，只收录艺人一侧的内容：账号本人的消息、资料与媒体一律不进数据集，
艺人原文里出现的账号昵称在构建期替换为占位符 `○○さん`。边界由
`scripts/pipeline/verify-dataset.ts` 校验，详见 `docs/planning/archive-expansion.md`。

## 数据流

```
构建产物（HTML/CSS/JS）
        │
        ▼
  clientLoader（浏览器）
        │  ArchiveClient：fetch + Zod 校验
        ▼
   Cloudflare R2
     archive/v2/manifest.json      版本与计数（max-age=300）
     archive/v2/rooms.json         房间
     archive/v2/users.json         艺人用户
     archive/v2/oshis.json         艺人
     archive/v2/media.json         媒体清单（原始 URL → 变体路径）
     archive/v2/rooms/<id>/*.json  消息与日期索引（immutable）
     archive/v2/schedules.json     日程（immutable）
     archive/v2/videos.json        直播视频与字幕（immutable）
     archive/v2/prime.json         付费私信（immutable）
     archive/v2/oshis/<id>.json    艺人资料与统计（immutable）
     archive/media/*.webp|mp4      图片与视频（immutable）
```

默认版本是 `v2`（`app/lib/archive/config.ts` 的兜底值与 `.env.example`）。`v1/` 保留在桶里用于对照与回滚。

- `ssr: false` 下 `clientLoader` 就是客户端取数边界，导航时由 React Router 管理 loading 状态。
- 数据不可变，一次会话内 `memo()` 复用同一次请求；跨会话交给 HTTP 缓存。
- 页面不直接 `fetch`，统一经 `app/lib/archive/client.ts`，返回值是 Zod 校验过的对象。

### 译文

文本消息可在构建期附加 `translation`（简体中文）。译文来源是版本库里的
`scripts/translations.json`（`messageId → 译文`），`build-dataset.ts` 按 id 合并进
`messages.json`；文件缺失或某条没有译文时，该字段不写入。

译文的生成、校验与上传流程见 [translation.md](./translation.md)。

界面默认只显示原文。单条译文在气泡内展开，整屏由房间头菜单的「显示译文」统一控制，
开关状态存于 `appStore`。

### 开发期数据源

`vite/archive-dev-server.ts` 是一个 dev-only 的 Vite 插件，把 `scripts/data/archive`
按同样的目录结构挂在同源路径下：

```
/archive/v2/*     → scripts/data/archive/v2/*
/archive/v1/*     → scripts/data/archive/v1/*（旧版本，保留对照）
/archive/media/*  → scripts/data/archive/media-public/*
```

- `media-originals`（495 MB 母带）不对外暴露。
- 视频支持 `Range`，进度条拖动可用。
- 配置层在 `import.meta.env.DEV` 下自动使用 `location.origin + /archive`，
  因此 `bun run dev` 不需要任何环境变量；生产构建必须显式提供 `VITE_ARCHIVE_BASE`。

## 模块

| 路径                          | 职责                                                      |
| ----------------------------- | --------------------------------------------------------- |
| `app/lib/archive/schema.ts`   | Zod schema 与推导类型，镜像数据契约                       |
| `app/lib/archive/client.ts`   | URL 拼接、取数、校验、媒体路径解析                        |
| `app/lib/archive/loaders.ts`  | `coreLoader` / `roomLoader` / `oshiLoader`，含会话内 memo |
| `app/lib/archive/rows.ts`     | 消息摊平成日期行 + 消息行（纯函数）                       |
| `app/lib/archive/stats.ts`    | 类型计数、按日/按月/按小时聚合（纯函数）                  |
| `app/lib/archive/search.ts`   | 文本消息字面搜索与命中片段（纯函数）                      |
| `app/lib/archive/schedule.ts` | 日程类型映射、近期/往期切分、月份分组（纯函数）           |
| `app/lib/archive/video.ts`    | 直播分段按 JST 日期归并为场次（纯函数）                   |
| `app/lib/time.ts`             | JST 日期与时间格式化（纯函数）                            |
| `app/components/shared/`      | 时间线、消息行、媒体查看器、搜索面板、日程列表、状态页    |
| `vite/archive-dev-server.ts`  | dev-only 本地归档服务（Vite 插件）                        |

## 路由

| 路由                   | 回答的问题                   |
| ---------------------- | ---------------------------- |
| `/`                    | 这份归档里有什么             |
| `/r/:slug`             | 她说过什么（时间线）         |
| `/r/:slug/stats`       | 她的活跃节奏                 |
| `/r/:slug/media`       | 她发过哪些图                 |
| `/oshi/:slug`          | 这份归档里关于她有哪些内容   |
| `/oshi/:slug/schedule` | 她最近在忙什么、过去做过什么 |
| `/about`               | 归档从哪里来                 |

`:slug` 是账号名（如 `/r/240y_k`、`/oshi/240y_k`），由 `app/lib/archive/slug.ts` 从
`room.owner.username` / `user.username` 生成；取数前的 UUID 转换也在这里完成，
R2 对象键不变。旧链接里的 UUID 仍能解析，不重定向。

聊天是房间级，日程与直播回放是艺人级：没有聊天房间的艺人（高尾奏音）
同样有资料页与日程页。

## 关键决策

### ADR-001：客户端直连 R2，不做 SSR 数据

- **决策**：`ssr: false`，loader 在浏览器执行。
- **理由**：数据只读且规模固定，SSR 需要维护服务器与数据副本；直连 R2 省掉这一层，且 R2 不收出口流量费。
- **后果**：首屏依赖客户端 JS；`/` 与 `/about` 预渲染保证有内容可抓取。

### ADR-002：日期按 JST 切分，且在构建期固化为 `date` 字段

- **决策**：`build-dataset.ts` 为每条消息写入 `date`（JST），`days.json` 与统计同样按 JST。
- **理由**：内容与用户语境都是日本时间；若客户端按 UTC 切日，23:30 的消息会落到前一天。
- **后果**：`messages.json` 比纯 UTC 版本多一个字段；日期分组不再依赖运行时时区。

### ADR-003：时间线虚拟化

- **决策**：`@tanstack/react-virtual`，`measureElement` 动态测高。
- **理由**：1467 条消息全量挂载会让滚动与首屏变慢。
- **后果**：锚点跳转需经 `scrollToIndex`；日期分隔行参与虚拟行，滚动时用顶部浮层提示当前日期。

### ADR-004：搜索交给 coss `Command`

- **决策**：items 交给 `Command`，`CommandList` 用渲染函数接收过滤后子集。
- **理由**：自行 `map` 全量会绕过 Base UI 的过滤与键盘导航，实测会出现「输入不生效」。
- **后果**：搜索只覆盖文本消息；匹配由 `Intl.Collator` 完成，中日英均适用。

### ADR-005：界面不写统计口径

- **决策**：统计口径只留在数据文档；页面只展示结果。
- **理由**：需要脚注才说清的数字说明它不属于这一屏。
- **后果**：统计页保留 4 个数字、活跃日历、发言时段、每月条数与星期分布；顶部不再写「按 JST」。日程页只显示「30 天内 N 条」，不解释推算规则。

### ADR-006：译文随数据集下发，界面默认只显示原文

- **决策**：译文在构建期合并进 `messages.json`，不做运行时请求；默认隐藏，单条可在气泡内展开，整屏可一次打开。
- **理由**：译文是静态内容，随消息一起校验与缓存，省掉第二份数据和一次请求；原文优先符合 F16。
- **后果**：新增或修改译文需要重跑 `build-dataset.ts`，`datasetVersion` 随之变化；未翻译的消息不显示任何译文入口。

### ADR-007：日程按艺人组织，界面只展示「近期 30 天 + 往期按月」

- **决策**：日程挂在 `/oshi/:slug` 下，不挂在房间下；页面切成「未来 30 天」与「往期（按月选）」两段。
- **理由**：日程属于艺人而非聊天房间，高尾奏音没有聊天房间但也有 703 条日程。原始数据覆盖 2019–2032，其中 1249 条晚于抓取时点，是周更节目的外推，不能当作事实展示。
- **后果**：`schedules.json` 保留全量并带 `estimated` 标记；界面按 `now` 切分（`splitSchedules`），更远的条目只在数据里。往期一次只渲染一个月，避免两年的日程堆一屏。

### ADR-008：直播回放按场次归并，只保留海报与字幕

- **决策**：`videos.json` 的 30 段短视频在界面按 JST 录制日归并成 4 场（`groupVideosBySession`），弹层展示整场字幕。
- **理由**：平台把一次直播拆成多段上传，逐段列出会让同一天的十几张海报铺满列表；mp4 签名已失效（403），可留存的是海报与字幕。
- **后果**：场次由客户端按 `publishedAt` 聚合，数据文件结构不变；新增视频自动进入对应场次。
