# 数据流水线

一条只读流水线，把「抓取 → 规范化 → 媒体优化 → 发布清单 → R2」串起来。所有步骤幂等、可重跑。

```
data/dump/<ts>/                 原始抓取（只读）
      │ build-dataset.ts
      ▼
data/archive/v1/                规范化数据集（640 KB）
      │ fetch-media.ts                 （master，392 MB，私有存档）
      ▼
data/archive/media-originals/
      │ optimize-media.ts
      ▼
data/archive/media-public/      网页素材（98 MB，公开）
      │ prepare-publish.ts
      ▼
data/publish/upload-manifest.json
      │ publish-r2.ts
      ▼
Cloudflare R2  <prefix>/v1/*、<prefix>/media/*
```

## 1. 清洗数据集

```bash
cd scripts
bun pipeline/build-dataset.ts
# 可选：--dump <dir> --out <dir>
```

产物：

| 文件 | 说明 |
| --- | --- |
| `manifest.json` | 版本、计数、文件 sha256 |
| `rooms.json` / `users.json` / `oshis.json` | 实体表 |
| `stats.json` | 全局统计（按日期/类型/小时） |
| `media.json` | 媒体清单与 variants |
| `rooms/<roomId>/messages.json` | 规范化消息（升序） |
| `rooms/<roomId>/days.json` | 日期索引 |

实测输出：640 KB、7 个文件；消息 gzip 132 KB。重复运行会先清空输出目录，结果确定（内容哈希一致）。

## 2. 下载媒体母带（时间敏感）

```bash
bun pipeline/fetch-media.ts --concurrency 6
```

- 读取 `data/archive/v1/media.json`，下载 `master` 到 `data/archive/media-originals/<key>.<ext>`。
- 每个文件校验 `content-length`，写 `_download.json`（sha256、bytes、content-type）。
- **签名 URL 会过期**（视频约 1 小时），必须在服务关停前完成；本次已全部下载：119/119，392 MB。
- 断点续跑：已存在且大小一致的文件会跳过；`--force` 强制重下。

## 3. 生成网页素材

```bash
bun pipeline/optimize-media.ts
```

依赖：ImageMagick（`magick`）、ffmpeg。

| 输入类型 | 输出 | 参数 |
| --- | --- | --- |
| 消息图片 | `<key>-1600.webp` + `<key>-400.webp` | 长边 ≤1600/400，q80/q72 |
| 头像 | `<key>-256.webp` | 长边 ≤256 |
| 背景/封面/艺人头像 | `<key>-1600.webp` | 长边 ≤1600 |
| 视频 | `<key>-720.mp4` | 缩放宽 ≤1280（720p），H.264 crf26，AAC 96k，faststart |

实测：

| 类别 | 输出体积 |
| --- | --- |
| 105 张消息图片（全尺寸+缩略图） | 19.1 MB（原 300 MB） |
| 3 个视频 720p | 83.0 MB（原 89 MB） |
| 视频封面 | 0.12 MB |
| 头像/背景/封面色 | 0.69 MB |
| **合计** | **98.2 MB** |

> 视频仍占大头，但只在点开时加载；若移动端体验不够，可再生成 540p 或 crf 30 版本（改 `optimize-media.ts` 的 ffmpeg 参数）。

输出 `media-public/index.json`：`key → {1600/400/256/video, bytes, size}`。`build-dataset.ts` 会读取它，把 variants 合并进 `media.json`；因此**先优化媒体、再重建数据集**，否则 variants 为空。

正确顺序：`fetch-media → optimize-media → build-dataset → prepare-publish`。

## 4. 生成发布清单

```bash
bun pipeline/prepare-publish.ts --prefix archive
```

输出 `data/publish/upload-manifest.json`：逐个对象记录 R2 key、本地路径、bytes、sha256、content-type、cache-control。实测 233 个对象 / 98.9 MB（数据集 8 + 媒体 225）。

## 5. 发布到 R2

```bash
# 先 dry-run 看命令
bun pipeline/publish-r2.ts --bucket replive-archive --dry-run

# 真上传（需要 wrangler 已登录或设置 CLOUDFLARE_API_TOKEN）
bun pipeline/publish-r2.ts --bucket replive-archive
```

`publish-r2.ts` 逐文件调用：

```
wrangler r2 object put replive-archive/archive/v1/manifest.json \
  --file ... --content-type application/json --cache-control "public, max-age=300"
```

> 不同 wrangler 版本参数略有差异；若 `--cache-control` 不支持，改用 R2 规则/Workers 统一设置响应头（见 `05_delivery.md`）。

## 6. 版本管理

- 数据集版本 = 内容哈希（`v1-41374c07`），写入 `manifest.datasetVersion`。
- R2 路径使用 `v1/` 主版本；数据冻结后不再变化。若未来必须修正，发布 `v2/` 并同步更新前端常量，不做原地覆盖。
- `manifest.json` 是唯一使用短缓存的入口（5 分钟）；其余文件 `immutable`。

## 7. 校验与重跑

建议每次发布前：

```bash
bun pipeline/verify-dataset.ts data/archive/v1   # 数量/唯一性/引用/哈希校验
```

（该脚本在 `pipeline/verify-dataset.ts`，见实现。）

重跑整条链：

```bash
bun pipeline/build-dataset.ts && \
bun pipeline/prepare-publish.ts
```

媒体步骤很慢且依赖网络，除非源数据变化，否则不必重跑。

## 8. 备份建议

- `media-originals/`（392 MB）是唯一不可再生资产：签名 URL 已失效，服务关停后无法重新下载。建议至少两份异地备份（移动硬盘 + 私有对象存储）。
- `data/archive/v1/` 可由 dump 重新生成，dump 本身也应归档（`data/dump/2026-11-29-10-03`）。
- `data/publish/upload-manifest.json` 保存了每个对象的 sha256，可用于恢复后的完整性核对。
