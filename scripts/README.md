# Replive API 逆向工具集

对 `api.replive.com` 的逆向、抓包归类与数据抓取脚本。零依赖，直接用 Bun 运行。

文档：

- [`docs/01_抓包归类.md`](./docs/01_抓包归类.md) — 抓包格式、Connect 协议、鉴权、端点清单
- [`docs/02_API规范.md`](./docs/02_API规范.md) — 字段级接口规范、分页语义、常用配方
- [`docs/03_数据抓取说明.md`](./docs/03_数据抓取说明.md) — 全量导出目录结构、命名规则、覆盖情况
- [`docs/handoff/00_README.md`](./docs/handoff/00_README.md) — **前端重构 handoff 总览**（PRD / 架构 / 数据模型 / 交付 / 实现）
- [`docs/proto/replive.proto`](./docs/proto/replive.proto) — 可直接交给 protobufjs 的定义
- `docs/_analysis/endpoints.json`、`replayed.json` — 机器生成的分析结果

## 快速开始

```bash
cd scripts

# 1) 从抓包提取 Bearer + refresh token（写入 data/token.json，已被 gitignore）
bun cli.ts token extract --captures "C:/Users/Chilfish/Desktop/tmp/replive.com"

# 2) 看 token 内容 / 到期时间
bun cli.ts token decode

# access token 过期后无需重新抓包：
bun cli.ts token refresh

# 3) 列房间、拉全部历史消息
bun cli.ts rooms
bun cli.ts messages --all --limit 1000 --out data/messages.json

# 4) 从消息里汇总用户
bun cli.ts users --from-messages data/messages.json --out data/users.json

# 5) 全量归档（原始 bin + wire 结构化 + 业务 json + 索引）
bun tools/dump-all.ts

# 6) 下载字幕并清洗为客户端数据集 + 媒体优化 + R2 发布清单
bun pipeline/fetch-subtitles.ts    # data/archive/subtitles.json（视频 id → 纯文本）
bun pipeline/build-dataset.ts      # data/archive/v2
bun pipeline/verify-dataset.ts
bun pipeline/prepare-publish.ts    # data/publish/upload-manifest.json
```

`pipeline/` 的冷启动顺序（每一步的输入都由上一步产出）：
`build-dataset`（先产出 `media.json`）→ `fetch-subtitles` 与 `fetch-media`（联网）→
`optimize-media`（写 `media-public/index.json`）→ 再跑一次 `build-dataset` 合并变体 →
`verify-dataset` → `prepare-publish`。已有 `media.json` 时可以从 `fetch-media` 起。

`data/token.json` 也可用环境变量代替：`REPLIVE_TOKEN=...`、`REPLIVE_GUEST_TOKEN=...`。

## 命令

| 命令 | 说明 |
| --- | --- |
| `token decode [jwt] [--file data/token.json]` | 解 JWT header/payload/到期时间 |
| `token extract [--captures dir]` | 从抓包取最新 Bearer + refresh token，写入 `data/token.json` |
| `token refresh` | 用 refresh token 换新 access token（`RefreshAccessToken`） |
| `token signup [--country JP] [--lang en]` | 游客注册，guest token 写入 `data/guest.json`（不能当 Bearer） |
| `token login --id-token <google_id_token>` | `UserAuthBySNS` 换 access + refresh token |
| `rooms [--limit]` | 已加入的聊天房间 |
| `messages [--limit] [--all] [--direction 0\|1] [--room <id>] [--out]` | 聊天历史；`--all` 自动翻页 |
| `room <roomId> --user <userId>` | 单房间详情 |
| `user <id\|me> [--profile] [--private] [--raw]` | 用户资料 |
| `search <query> [--limit]` | 用户搜索（`limit` 必传） |
| `followings [--user me] [--limit]` | 关注的艺人 |
| `followed [--limit]` | 粉丝 |
| `oshis` / `recommended` | 我的 / 推荐的艺人 |
| `videos <userId> [--limit] [--all] [--out]` | 用户直播视频（mp4/封面/gif/字幕地址） |
| `schedules --oshi <id> --from YYYY-MM-DD --to YYYY-MM-DD` | 艺人日程 |
| `users --from-messages <file> [--profile]` | 汇总消息发送者，`--profile` 再补全详情 |
| `call <path> [--hex <req>] [--get]` | 任意接口探测 |
| `dump <path> [--hex <req>] [--get]` | 打印响应 wire 结构 |

一次性分析脚本在 `tools/`：`analyze-captures.ts`（抓包归类）、`replay-captures.ts`（复放）、`dump-all.ts`（全量导出）、`reindex-dump.ts`（重建导出索引）、`probe-*.ts`（分页/限额/鉴权探测）。

## 目录

```
src/
  wire.ts         无 schema 的 protobuf wire 解析 / 渲染
  capture.ts      抓包文本解析
  connect.ts      Connect 协议客户端（GET base64 / POST proto）
  protowriter.ts  极简 proto 编码器
  api.ts          业务封装（房间/消息/用户/视频/日程）
  dump.ts         全量导出落盘器（manifest / INDEX）
tools/            一次性分析、探测、全量抓取；translate.ts 是译文流水线
pipeline/         dump → 数据集 → 媒体 → R2 发布清单
docs/             文档、handoff、生成的 .proto
data/             运行产物（token、json、archive、dump，gitignore）
```

## 数据流水线

| 命令 | 作用 |
| --- | --- |
| `bun pipeline/fetch-subtitles.ts` | 下载视频 `.vtt`，转成 `data/archive/subtitles.json` 纯文本 |
| `bun pipeline/build-dataset.ts` | dump → `data/archive/v2` 规范化数据集 |
| `bun pipeline/verify-dataset.ts` | 数据集完整性校验（含「只呈现艺人」边界） |
| `bun pipeline/fetch-media.ts` | 下载原始媒体到 `media-originals`（时间敏感） |
| `bun pipeline/optimize-media.ts` | WebP / 720p 输出到 `media-public`；默认清理数据集未引用的变体（`--no-prune` 关闭） |
| `bun pipeline/prepare-publish.ts` | 生成 `data/publish/upload-manifest.json` |
| `bun pipeline/publish-r2.ts --bucket <name>` | 上传到 Cloudflare R2 |
| `bun tools/translate.ts pending\|check\|merge\|subset-manifest` | 译文清单、校验、合并与只含数据集的发布清单；见 [`../docs/translation.md`](../docs/translation.md) |

前端重构请从 [`docs/handoff/00_README.md`](./docs/handoff/00_README.md) 开始。

## 已知限制

- 抓包 body 二进制已被文本化破坏，不能直接解析；分析一律走重放拿真实字节。
- access token 只有 1 小时；`data/token.json` 里存了 refresh token，`rpc()` 会自动续期，也可手动 `bun cli.ts token refresh`。
- `ListMyOshis` 与 `GetMyLanguage` 等个别接口会偶发 `ECONNRESET`，重试或换带参请求。
- `ListChatMessagesOfJoinedChatRooms` 只能看到当前账号已加入的房间。
- 视频 mp4 与 gif 走 `vod.replive.com` 签名地址，抓取后即过期（403），只能镜像海报与字幕。
