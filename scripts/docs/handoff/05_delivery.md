# 数据交付与客户端消费

## 1. R2 对象布局

```
<prefix>/                         默认前缀 archive
  v2/                             当前默认版本；v1/ 保留用于对照与回滚
    manifest.json                 版本、计数、文件哈希（唯一短缓存入口）
    rooms.json
    users.json
    oshis.json
    oshis/<oshiId>.json           单艺人资料与统计
    stats.json
    schedules.json
    videos.json
    prime.json
    media.json
    rooms/<roomId>/messages.json
    rooms/<roomId>/days.json
  media/
    <key>-1600.webp
    <key>-400.webp
    <key>-256.webp
    <key>-720.mp4
    index.json                    优化索引（可选，客户端一般不用）
```

URL 示例：

```
https://data.example.com/archive/v2/manifest.json
https://data.example.com/archive/v2/rooms/d155.../messages.json
https://data.example.com/archive/media/f5697ee4212db752-400.webp
```

`v2` 数据集 13 个文件 1.7 MB（`schedules.json` 920 KB 占大头，消息 gzip 131 KB）；媒体 359 个文件 101.5 MB（按需）。发布清单共 372 个对象。

## 2. HTTP 头

| 对象 | Content-Type | Cache-Control |
| --- | --- | --- |
| `v2/manifest.json` | `application/json; charset=utf-8` | `public, max-age=300` |
| 其它 `v2/*.json` | 同上 | `public, max-age=31536000, immutable` |
| `media/*.webp` | `image/webp` | `public, max-age=31536000, immutable` |
| `media/*.mp4` | `video/mp4` | `public, max-age=31536000, immutable` |
| `media/index.json` | `application/json` | `public, max-age=31536000, immutable` |

- 数据冻结，使用 `immutable` 避免重复校验；版本升级时改路径 `v2/`。
- R2 支持 `Range`，视频拖动进度条可直接工作。
- 建议开启 Cloudflare 缓存（自定义域 + 橙色云），命中后几乎零回源。

## 3. CORS

若站点与数据不同域（`archive.example.com` ↔ `data.example.com`），给 R2 桶配置 CORS：

```json
[
  {
    "AllowedOrigins": ["https://archive.example.com"],
    "AllowedMethods": ["GET", "HEAD"],
    "AllowedHeaders": ["*"],
    "ExposeHeaders": ["ETag", "Content-Length", "Content-Range"],
    "MaxAgeSeconds": 86400
  }
]
```

若用 Cloudflare Pages Functions / Worker 把 `/data/*` 反代到 R2 binding，则同源、无需 CORS：

```ts
// functions/data/[[path]].ts （Pages Functions 示例）
export const onRequest: PagesFunction<{ ARCHIVE: R2Bucket }> = async ({ params, env }) => {
  const key = "archive/" + (params.path as string[]).join("/");
  const obj = await env.ARCHIVE.get(key);
  if (!obj) return new Response("Not found", { status: 404 });
  return new Response(obj.body, { headers: { "content-type": obj.httpMetadata?.contentType ?? "application/octet-stream" } });
};
```

推荐同源反代：省 CORS、可统一加头、可限制访问。

## 4. 客户端加载时序

```
启动
 ├─ GET v2/manifest.json            ~1 KB   (校验 datasetVersion)
 ├─ GET v2/rooms.json               ~1 KB
 ├─ GET v2/users.json               ~2 KB
 ├─ GET v2/stats.json               ~11 KB
 └─ GET v2/media.json               ~100 KB (可按需，媒体页/查看器再拉)
进入房间
 ├─ GET v2/rooms/<id>/messages.json 130 KB gzip
 └─ GET v2/rooms/<id>/days.json     <1 KB
图片/视频
 └─ GET media/<key>-400.webp  → 点击后 <key>-1600.webp / <key>-720.mp4
```

- 首屏关键路径 ≈ 20 KB（core）+ 130 KB（房间）。`schedules.json`（920 KB）只在日程页读取。
- `media.json` 可以在首屏后空闲时预取；它决定媒体 URL 映射与「缓存全部图片」的范围。
- 所有请求失败都要有可重试的 UI；不要让空状态与错误状态混淆。

## 5. 本地消费（只读数据的最佳实践）

| 场景 | 方案 |
| --- | --- |
| 二次访问 | IndexedDB 存 `manifest` + `rooms/users/stats` + 最近访问房间的 `messages`，key 带 `datasetVersion` |
| 版本变化 | 启动时比对 `manifest.datasetVersion`；不一致则后台更新并清理旧键 |
| 媒体 | 默认只走 HTTP 缓存；「缓存全部图片」把 `media.json` 中 `kind=message-image` 的 `w1600`（或 `w400`）写入 Cache Storage |
| 离线 | Service Worker 预缓存 app shell + core JSON；房间数据首次访问后再可离线 |
| 进度 | 「缓存全部图片」按 `bytes` 汇总（`media.json` 已提供），显示 已完成/总量 |
| 内存 | 1467 条消息直接驻留；不需要分页/窗口淘汰 |

建议的 IndexedDB 结构：

```
db: replive-archive
  meta      { datasetVersion, cachedAt }
  core      { rooms, users, oshis, stats, media }
  rooms     <roomId> -> { messages, days }
  prefs     { lastRoomId, theme, archivedNoticeDismissed }
```

## 6. 版本与发布

1. 数据变化 → 重新构建数据集，得到新的 `datasetVersion`。
2. 结构不变的小修正：覆盖当前版本目录（现在是 `v2/`），再 Purge 该路径的缓存。`immutable` 会让未清理的旧客户端继续读旧文件。
3. 结构变化或需要可回滚：发布新路径（`v3/`），前端 `VITE_DATASET_PATH` 指向新版本并重新部署，保留旧版本至少一个发布周期。
4. 前端部署后，`manifest.json` 的 5 分钟缓存会自然切换；老页面下次加载时拉新版本。

## 7. 访问控制选项

| 方案 | 优点 | 代价 |
| --- | --- | --- |
| 公开桶 + 自定义域（推荐） | 最简单、最便宜、CDN 友好 | 任何拿到链接的人可访问 |
| 公开 + `robots.txt` / `X-Robots-Tag: noindex` | 不被搜索引擎收录 | 仍可被直接访问 |
| Cloudflare Access | 限定邮箱/域名 | 每次请求要过鉴权，离线缓存复杂 |
| Worker 签名的短期 URL | 可控分享 | 需要 Worker、URL 会过期、破坏 CDN 缓存 |

当前是个人归档，建议「公开 + noindex + 不主动传播」，在 `/about` 说明版权与下架方式。

## 8. 成本估算

| 项 | 用量 | 费用 |
| --- | --- | --- |
| R2 存储（公开素材） | 0.1 GB | ≈ $0.0015/月 |
| R2 存储（私有母带，可选） | 0.4 GB | ≈ $0.006/月 |
| R2 出口流量 | 无限 | **$0**（R2 不收 egress） |
| Cloudflare Pages | 静态站点 | 免费额度足够 |
| 域名 | 1 个 | 按年计 |

结论：长期运行成本几乎为 0，主要成本是一次性的整理与前端开发。
