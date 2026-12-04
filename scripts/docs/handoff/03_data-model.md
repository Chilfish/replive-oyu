# 数据模型与清洗规则

## 1. 源数据

原始抓取在 `data/dump/2026-11-29-10-03/`，每个接口保存 `.bin`（protobuf）+ `.wire.json`（字段树）。与本项目直接相关的：

| dump 文件 | 内容 | 使用方式 |
| --- | --- | --- |
| `chat/rooms.json` | 房间列表（含 owner、粉丝数、最后消息时间） | 生成 `rooms.json` |
| `chat/messages.json` | 全部消息（已去重、升序） | 生成 `rooms/<id>/messages.json` |
| `chat/prime-rooms.json` | 付费房间（结构与普通房间不同） | 只取封面图进媒体清单，不参与时间线 |
| `users/<id>/user.json` + `profile.json` | 用户资料 | 合并成 `users.json` |
| `oshis/my-oshis.json`、`oshis/followings.json` | 艺人 | 合并成 `oshis.json` |
| `oshis/recommended.json` | 推荐艺人（全局内容） | **不进入数据集**，只保留在 dump |
| `stats`（构建期计算） | 聚合统计 | 生成 `stats.json` |

## 2. 清洗规则

1. **去重**：消息按 `id` 去重；房间按 `roomId`，用户按 `id`，艺人按 `id`。
2. **排序**：消息按 `createdAt` 升序，时间相同按 `id` 升序，保证稳定。
3. **时间**：保留 ISO 8601 UTC 字符串 `createdAt`，同时写入毫秒时间戳 `ts` 方便客户端排序/筛选。展示层统一转 JST。
4. **用户合并优先级**：`GetUserProfile`（新版字段）> `GetUser`（旧版字段）> 消息内嵌 sender 快照。合并策略为「非空字段覆盖」。
5. **空值**：所有空字符串、`null`、`undefined` 字段从输出中剔除，减小体积。
6. **消息类型**：`type` 只允许 `text|image|video|unknown`；未知编码保留为 `unknown`。
7. **媒体抽取**：从消息的 `imageUrl/videoUrl/videoThumbnailUrl`、用户头像/背景、艺人头像、付费房封面收集 URL，按 URL 的 sha256 前 16 位生成 `key`。
8. **媒体去重**：同一 URL 只保留一条；不同用户共用头像时只下载一次。
9. **推荐列表剔除**：`ListRecommendedOshis` 是平台级内容，不属于账号档案，避免媒体体积膨胀。
10. **日期索引**：为每个房间生成 `days.json`（`[{date, index}]`），客户端跳转日期不需要扫描全量消息。

## 3. 规范化 Schema

### 3.1 manifest.json

```ts
interface Manifest {
  datasetVersion: string;      // "v1-41374c07"，内容哈希
  generatedAt: string;         // ISO
  source: { dump: string };
  counts: {
    rooms: number;
    users: number;
    oshis: number;
    messages: number;
    media: number;
    mediaPublicBytes: number;
  };
  stats: { firstMessageAt: string; lastMessageAt: string; daysWithMessages: number };
  files: { path: string; bytes: number; sha256: string }[];   // 数据集内文件的完整性清单
}
```

### 3.2 rooms.json

```ts
interface Room {
  id: string;
  ownerUserId: string;
  ownerId?: string;
  owner?: User;              // 内嵌快照，方便列表页直接渲染
  fanCount?: number;         // ChatRoom.6，粉丝/会员数
  createdAt?: string;
  lastMessageAt?: string;
  messageCount: number;
  firstMessageAt?: string;
  firstMessageDate?: string; // "2025-04-18"
  lastMessageDate?: string;
  daysWithMessages?: number;
  mediaCount?: { images: number; videos: number };
}
```

### 3.3 users.json

```ts
interface User {
  id: string;
  username?: string;
  displayName?: string;
  avatar?: string;
  bio?: string;
  background?: string;
  icon?: string;             // 主页 emoji
  createdAt?: string;
  followerCount?: number;
  oshiId?: string;           // 所属艺人
  profileUrl?: string;
  oshiUrl?: string;
}
```

### 3.4 oshis.json

```ts
interface Oshi {
  id: string;
  name?: string;
  avatar?: string;
  userId?: string;
  profileUrl?: string;
  createdAt?: string;
}
```

### 3.5 rooms/<roomId>/messages.json

```ts
interface Message {
  id: string;                // 稳定锚点
  roomId: string;
  senderId: string;
  type: "text" | "image" | "video" | "unknown";
  text?: string;
  translation?: string;      // 简体中文译文，来自 scripts/translations.json，缺失即未翻译
  createdAt: string;         // ISO UTC
  ts: number;                // 毫秒时间戳
  media?: {
    image?: string;          // 原始 URL，用于追溯
    video?: string;
    thumbnail?: string;
  };
}
```

译文不在抓取阶段产生。人工或本地模型生成后写进版本库的 `scripts/translations.json`
（`{ "<messageId>": "<简体中文>" }`），`build-dataset.ts` 按 id 合并；没有条目的消息
不写 `translation` 字段，客户端据此隐藏译文入口。

示例（真实数据）：

```json
{
  "id": "2c78564a-dd99-4ecb-99a4-b862576cb847",
  "roomId": "d155d9fe-6de3-4fcc-b2af-17eee11e65e4",
  "senderId": "844f3a16-4b17-4d6f-93cf-0244c1bacb6a",
  "type": "text",
  "text": "ゆるりと鬼のようなタスク処理day\n～ヴァンガードの配信をみながら～",
  "createdAt": "2026-11-29T05:56:48.433Z",
  "ts": 1795931808433
}
```

### 3.6 rooms/<roomId>/days.json

```ts
{ date: string; index: number }[]   // index 指向 messages.json 中该日第一条
```

### 3.7 stats.json

```ts
interface Stats {
  generatedAt: string;
  totalMessages: number;
  totalRooms: number;
  totalUsers: number;
  totalOshis: number;
  byType: Record<string, number>;
  firstMessageAt: string | null;
  lastMessageAt: string | null;
  daysWithMessages: number;
  byDate: Record<string, number>;   // "YYYY-MM-DD" -> 条数
  byHour: number[];                 // 0-23，UTC
  byWeekday: number[];              // 0-6，UTC
  media: { images: number; videos: number };
}
```

> 注：`byHour/byWeekday` 是构建期按 UTC 统计的；如果产品要按 JST 展示，客户端转一下即可（或后续在构建期改成 JST）。

### 3.8 media.json

```ts
interface MediaEntry {
  key: string;                 // sha256(url).slice(0,16)
  url: string;                 // 原始 URL（可能失效，仅作追溯）
  kind: "message-image" | "message-video" | "message-video-thumb"
      | "avatar" | "background" | "oshi-avatar" | "prime-cover";
  ref: string;                 // 引用者 id（消息 id / 用户 id / 艺人 id）
  master: string;              // 原始文件（不发布）
  variants?: {
    w1600?: { path: string; bytes: number };
    w400?:  { path: string; bytes: number };
    w256?:  { path: string; bytes: number };
    video?: { path: string; bytes: number };
  };
  publicBytes: number;
}
```

客户端解析规则：

- 图片消息：优先 `variants.w400` 作缩略图，`w1600` 作大图；缺失时回退原始 `url`。
- 视频消息：`variants.video` 播放；缩略图从该消息关联的 `message-video-thumb` 条目获取（通过 `ref` 匹配）。
- 头像：`w256`；背景/封面：`w1600`。

## 4. 数据质量与已知缺口

| 项 | 情况 |
| --- | --- |
| 消息完整性 | 正反两个方向各拉一遍，1524 条 id 完全一致；无重复、无缺失 |
| 消息来源 | 只有艺人本人发言；粉丝回复仅艺人可见，接口不下发 |
| 房间 | 当前账号只加入 1 个房间；多房间已按 roomId 目录结构预留 |
| 未知类型 | 1 条 `type=unknown`（原始 type 编码未识别），文本/媒体字段为空 |
| 点赞/已读 | 接口未返回消息级点赞、已读状态，归档不包含 |
| 编辑/删除 | 无法得知历史消息是否被编辑或删除，归档为抓取时状态 |
| 用户 | 只有 3 个用户（我、西尾夕香、高尾奏音）；粉丝 482 人只有基础字段，不进入主数据 |
| 媒体 | 原始 URL 会随服务关停/签名过期失效，必须使用镜像后的 variants |
| 时区 | 源数据 UTC；产品展示需统一 JST |
| 统计 | `byHour/byWeekday` 当前为 UTC，展示前需转换 |

## 5. 构建期不变量（建议在 CI 校验）

1. `messages.length === manifest.counts.messages`
2. 每个房间 `messages.length === room.messageCount`
3. 消息 `id` 唯一、`createdAt` 单调不减
4. 每条消息的 `senderId` 存在于 `users.json`
5. 每条媒体的 `key` 唯一，且 `publicBytes > 0`
6. `days.json` 的 index 落在消息数组范围内
7. `manifest.files` 的 sha256 与磁盘一致

`pipeline/verify-dataset.ts` 可按上述清单实现（当前以构建脚本内的确定性逻辑保证，建议补显式校验脚本）。
