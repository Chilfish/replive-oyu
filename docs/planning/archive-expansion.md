# 归档内容扩充：调研与方案

调研日期：2026-12-04。对象：`scripts/data/dump/2026-11-29-10-03` 与由它清洗出的 `scripts/data/archive/v1`。

本文是决策依据，记录「已有数据里有什么、哪些没进站点、为什么这样取舍」。落地后的事实以
[architecture.md](../architecture.md) 与数据契约文档为准；未做的留在 [backlog.md](./backlog.md)。

## 0. 边界

站点面向公众，只呈现艺人一侧的内容。归档里属于「我」（账号 `Chilfish`）的部分一律不进入数据集：

| 内容 | 数量 | 处理 |
| --- | --- | --- |
| 我发出的消息 | 61 条 | 不进数据集 |
| 我的资料、头像、背景 | 3 个媒体 | 不进数据集 |
| 付费私信的「我」一侧 | 1 条高尾奏音的欢迎语 | 属于艺人发言，保留；会员信息不出现 |
| 艺人消息里点名的「Chilfish」 | 10 条 × 14 处 | 构建期替换为「○○さん」占位 |
| 聊天记录里我发出的 61 条 | — | 时间线只剩艺人的单向发言 |

占位符由 `scripts/pipeline/build-dataset.ts` 的替换表统一处理，原文保留在 dump 与本地
`translations.json` 不动。替换只作用于艺人消息的 `text` 与译文，不做模糊匹配。

## 1. 现有数据集

`v1` 现在只有 1 个房间、1524 条消息、3 个用户、119 个媒体（103 MB 公开体积），
统计页用前端重算，`stats.json` 实际未被读取。

关键事实（全部按艺人消息计）：

- 1463 条消息，覆盖 500 个 JST 日期、20 个月，最长连续 26 天（2025-05-03 起），没有 ≥7 天的断档。
- 类型：文本 1355、图片 105、视频 3。
- 发言时段集中在 JST 22 点（167 条）与 23 点（160 条），凌晨 5–7 点几乎为空。
- 星期分布：周六 249、周二 235 最多，周四 161 最少。

## 2. 已抓取但未进站点的数据

下表的数量来自 dump，未做任何推测补全。

| 数据源 | 规模 | 现状 | 结论 |
| --- | --- | --- | --- |
| 艺人日程 `oshis/<id>/schedules.json` | 西尾 1047 条、高尾 703 条；882 个 JST 日期 | 未进数据集 | 进站点，独立一屏 |
| 日程封面 | 54 个不同 URL（西尾 1、高尾 53） | `media.json` 里没有 | 镜像后进媒体清单 |
| 直播视频 `videos.json` | 30 条，时长合计 52 分钟，2026-04 ~ 2026-09 | 未进数据集 | 只保留元数据 + 海报 + 字幕 |
| 视频字幕 `.vtt` | 30 段，合计 62 KB | 未镜像 | 转成纯文本，可全文检索 |
| 付费私信 `chat/prime-messages.json` | 1 条（高尾奏音欢迎语） | 被映射成 `type=unknown`，文本塞进 `imageUrl` | 修正后进入对应艺人的「私信」 |
| 艺人资料字段 | `followerCount` 591 / 445、`icon`、背景图 | 数据集里有，界面只用头像与名字 | 资料页展示 |

不可用的部分：

- 直播视频 mp4（`vod.replive.com`）签名已过期，返回 403，无法镜像。
- gif 动图可访问但合计 37 MB，与「仅海报」的决定冲突，放弃。
- 日程里抓取时点（2026-11-29）之后的 751 + 505 条是周更日程的外推，语义是「预定」而非「未来事实」。

## 3. 发现的数据错误

### 3.1 发送者归属

`ChatMessage` 的字段 1 是房间里的「对方用户」，真正的发送者是内嵌的 `sender.id`。
现有清洗直接取字段 1 当 `senderId`，使 61 条我的回复被标成艺人发出，
界面又用 `userOf={() => room.owner}` 无条件套上艺人的头像与昵称。

修正后这 61 条在「只呈现艺人」的边界下被排除，字段名与语义都对上。

### 3.2 付费消息字段错位

`prime-messages.json` 里唯一那条消息把文本写进了 `imageUrl`，`type` 落到 `unknown`。
原始 wire 显示文本在字段 7、类型字段 5 为 `1`。修正映射函数后按文本消息处理。

### 3.3 统计口径注释

`03_data-model.md` 写 `byHour/byWeekday` 是 UTC，`build-dataset.ts` 实际按 JST 统计。
以代码为准，文档已改正。

## 4. 方案

### 4.1 数据集扩展（`v2` 目录）

新增文件，全部由 `build-dataset.ts` 生成：

```
archive/v2/
  manifest.json
  rooms.json  users.json  oshis.json  media.json
  stats.json                       站点级汇总（前端只读这一份）
  rooms/<id>/messages.json         艺人消息
  rooms/<id>/days.json
  oshis/<oshiId>.json              { profile, counts }
  schedules.json                   全部日程，按 startAt 升序
  videos.json                      直播视频元数据 + 字幕文本
```

- **站点根切换到 `v2`**：`VITE_DATASET_PATH` 默认值改为 `v2`。不覆盖 `v1`，便于回滚与对照。
- **日程字段**：`id, oshiId, type, title, platform, note, coverUrl, startAt, endAt, estimated`。
  `type` 保留原始整数，前端按 `1 活动 / 2 电视 / 3 直播 / 4 票务 / 5 贩售 / 6 纪念日 / 8 其他` 映射，
  映射表放 `app/lib/archive/schedule.ts`，未识别的类型显示为「其他」。
- **外推标记**：`startAt` 晚于 dump 时间（`2026-11-29T10:03:13Z`）的日程在构建期写 `estimated: true`。
  界面只展示未来 30 天与往期，更远的条目留在数据里。
- **视频字段**：`id, oshiId, publishedAt, durationMs, shareUrl, posterUrl, subtitleUrl, subtitleText`。
  不保存 mp4/gif 原始地址（已失效，留着会误导）。界面按 JST 日期把分段归并成场次。
- **私信**：付费消息单独写到 `prime.json`，按 `oshiId` 分组为 `{ oshiId, messages }`；
  界面只显示艺人说的话，不显示会员身份。

### 4.2 媒体清单

`kind` 新增 `schedule-cover`、`video-poster`。优化尺寸：

- `schedule-cover`：`w400`（列表用）+ `w1600`（详情用）。
- `video-poster`：`w1600` 一张。

`fetch-media.ts` 与 `optimize-media.ts` 按 `kind` 分派尺寸，现有 `avatar/background` 规则不变。

### 4.3 页面

| 路由 | 回答的问题 | 结构 |
| --- | --- | --- |
| `/` | 这份归档里有什么 | 房间卡片 + 没有房间的艺人卡片 |
| `/r/:roomId` | 她说过什么 | 现有时间线 |
| `/r/:roomId/stats` | 她的活跃节奏 | 4 个数字：总消息/活跃天数/最长连续/媒体数；发言时段（JST 小时）；活跃日历；每月条数；星期分布 |
| `/r/:roomId/media` | 她发过哪些图 | 现有画廊 |
| `/oshi/:oshiId` | 这份归档里关于她有哪些内容 | 资料、聊天记录与日程入口、未来 30 天的前几条安排、直播回顾场次、关注后收到的消息 |
| `/oshi/:oshiId/schedule` | 她最近在忙什么、过去做过什么 | 「未来 30 天」与「往期」两段；往期按月选，类型筛选写 URL |
| `/about` | 归档从哪里来 | 补数据集版本、抓取时间、dump 标识、计数、媒体体积 |

日程挂在艺人下而非房间下：高尾奏音没有聊天房间，仍有 703 条日程与 30 段直播回放。
资料页不显示粉丝数之外的个人统计，也不复制日程页的完整列表。

新增页面遵守信息预算：每屏一个主问题，日程页不重复时间线的内容，资料页不重复统计页的数字。

### 4.4 不做的部分

- 粉丝数趋势：只有单点快照。
- gif 动图：37 MB，播放器已不可用，收益与体积不匹配。
- 翻译扩展：现有 9 条译文保留，不扩大语料。
- 「今天回顾」「一年前的今天」：装饰性。

## 5. 验收

- `bun pipeline/verify-dataset.ts` 通过，且新增检查：
  - 消息 `senderId` 全部属于 `oshis.json` 对应的艺人；
  - `messages.json` 里不存在账号 `3c6f015c-a221-49a2-88aa-b9d03460c641` 的任何痕迹；
  - 艺人消息文本与译文不含「Chilfish」；
  - 每条日程的 `coverUrl` 若存在，必在 `media.json` 里；
  - 每条视频都有 `posterUrl` 与 `subtitleText`；
  - 付费私信的发送者是艺人。
- 三档宽度（360 / 768 / 1440）无横向溢出。
- 日程页的类型与月份筛选写进 URL，刷新后保持。
- `bun run typecheck`、`bun run lint`、`bun run test` 全绿。
