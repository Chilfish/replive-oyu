# Replive 归档站 · Handoff 总览

> 面向对象：接手前端重构的工程师。
> 状态：数据已冻结并本地落盘；前端可完全重写（旧实现仅作参考）。
> 目标产物：一个只读、纯静态、长期可用的 Replive 历史聊天归档站。

## 1. 一句话方案

把「账号数据」清洗成很小的一组 JSON（全量消息 gzip 后约 130 KB），媒体转成 WebP/720p 后放 Cloudflare R2；前端是纯静态 SPA，启动时拉核心数据、进入房间时拉消息、媒体按需加载，并用 IndexedDB + Cache Storage 做本地消费与离线。

## 2. 关键数字（截至 2026-11-29）

| 项目 | 数值 |
| --- | --- |
| 聊天房间 | 1（西尾夕香，`d155d9fe-6de3-4fcc-b2af-17eee11e65e4`） |
| 消息 | **1524 条**，2025-04-18 → 2026-11-29（UTC），覆盖 511 天，跨度 590 天 |
| 消息类型 | 文本 1415 / 图片 105 / 视频 3 / 未知 1 |
| 文本长度 | 平均 30 字，最长 235 字 |
| 用户 / 艺人 | 3 / 2 |
| 规范化数据集 | 7 个文件，640 KB；消息 `messages.json` gzip **132 KB** |
| 媒体引用 | 119 个 URL |
| 原始母带 | **392 MB**（105 张原图约 300 MB + 3 个视频 89 MB） |
| 网页素材 | **98.2 MB**（图片 WebP 19 MB，视频 720p 83 MB；消息图片单张全尺寸约 130–470 KB、缩略图约 15–27 KB） |
| 上传清单 | 233 个对象，98.9 MB |

> 媒体的大头是 3 个视频，且只在用户点开时加载；首屏与时间线实际只需要约 130 KB 数据 + 每张图 15–160 KB。

## 3. 已有产物与位置

| 路径 | 内容 |
| --- | --- |
| `data/dump/2026-11-29-10-03/` | 原始抓取归档：每个请求的 `.bin` + 完整字段树，`INDEX.md` 可逐文件追溯 |
| `data/archive/v2/` | **清洗后的规范化数据集**（客户端实际消费的数据）；`v1/` 保留对照 |
| `data/archive/media-originals/` | 119 个原始媒体（master，392 MB，长期存档） |
| `data/archive/media-public/` | 优化后的网页素材（98 MB + `index.json`） |
| `data/publish/upload-manifest.json` | R2 上传清单（key / sha256 / bytes / content-type / cache-control） |
| `pipeline/` | 清洗、媒体下载/优化、发布清单、R2 上传脚本 |

## 4. 文档索引

| 文档 | 内容 |
| --- | --- |
| [`01_PRD.md`](./01_PRD.md) | 产品需求：用户、范围、功能优先级、验收标准、性能预算 |
| [`02_architecture.md`](./02_architecture.md) | 总体架构、技术选型、模块划分、数据访问层、缓存策略 |
| [`03_data-model.md`](./03_data-model.md) | 源数据梳理、清洗规则、规范化 schema、数据质量与缺口 |
| [`04_pipeline.md`](./04_pipeline.md) | 清洗/媒体镜像/优化/校验/R2 发布流水线与命令 |
| [`05_delivery.md`](./05_delivery.md) | R2 布局、HTTP 缓存与 CORS、客户端加载时序、离线策略、成本 |
| [`06_frontend-impl.md`](./06_frontend-impl.md) | 页面/组件/时间线/搜索/媒体查看器的实现细节与任务拆分 |
| [`07_ops-handoff.md`](./07_ops-handoff.md) | 部署、域名、维护、风险与待确认事项 |

## 5. 核心决策（ADR 摘要）

| 决策 | 选择 | 理由 |
| --- | --- | --- |
| 应用形态 | 纯静态 SPA | 数据只读、无后端、成本最低；CDN 缓存即可 |
| 数据交付 | R2 静态文件 + CDN | 免出口流量费；对象存储天然适合不可变归档 |
| 数据版本 | 内容哈希 `datasetVersion` + 路径版本 `v1/` | 一套数据长期冻结，可设置 `immutable` 缓存 |
| 消息加载 | 进入房间一次性加载全量（132 KB gzip） | 1524 条规模很小，客户端搜索/跳转/统计都更简单 |
| 媒体 | master 私有存档 + public WebP/MP4 | 原始 URL 会失效（签名/关服），必须自托管；原图太大不适合直接下发 |
| 搜索 | 客户端内存子串匹配 | 数据量小，无需预建索引；日文无需分词 |
| 时间展示 | 统一 JST（UTC+9） | 内容与用户语境都是日本时间 |
| 图表/统计 | 构建期生成 `stats.json` | 避免客户端重复计算；也便于首屏快速渲染 |
| 旧代码 | 不继承实现，只继承产品观察 | 旧代码是单房间 demo，数据模型与新归档不一致 |

## 6. 快速开始

```bash
cd scripts

# 1) 已完成的产物可直接使用
ls data/archive/v2
ls data/archive/media-public

# 2) 重新生成（无需重新抓接口）
bun pipeline/build-dataset.ts
bun pipeline/fetch-media.ts          # 仅在需要补下载时
bun pipeline/optimize-media.ts       # 仅在媒体有更新时
bun pipeline/prepare-publish.ts

# 3) 发布到 R2（需配置 wrangler + bucket）
bun pipeline/publish-r2.ts --bucket replive-archive --dry-run
```

前端工程建议在仓库根目录重建（`src/` 可整体替换），数据通过 `https://<R2_DOMAIN>/archive/...` 获取，详见 `05_delivery.md`。

## 7. 非目标（本期明确不做）

- 登录、发消息、关注/订阅、支付、直播、通知等一切写操作。
- 多用户社区：当前归档只有 1 个房间、3 个用户。
- 后端服务/数据库：运行期不依赖任何动态服务。
- 抓取新数据：接口随服务关停，归档已冻结。
