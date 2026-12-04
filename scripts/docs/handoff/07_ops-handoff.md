# 运维与交接

## 1. 仓库改造建议

当前仓库是 Vite + React + Tailwind + shadcn 的单页应用，`src/` 可以整体替换。建议最终结构：

```
replive/
  src/                     新前端（见 02_architecture.md 模块划分）
  public/                  favicon、robots.txt、静态占位图
  scripts/                 数据抓取与清洗（本目录，保留）
    data/                  产物（gitignore）
    docs/handoff/          本文档
  data/                    不建议放仓库；产物在 scripts/data 下
  package.json
  vite.config.ts
```

如果希望仓库更干净，可把 `scripts/` 独立成 `archive-pipeline/` 子包，但没必要。

## 2. 环境变量

| 变量 | 示例 | 用途 |
| --- | --- | --- |
| `VITE_ARCHIVE_BASE` | `https://data.example.com/archive` | 数据集根地址（末尾不带 `/`） |
| `VITE_DATASET_PATH` | `v2` | 数据集版本路径 |
| `VITE_PUBLIC_MEDIA` | （留空则 `${BASE}/media`） | 媒体根地址，便于分离域名 |

本地开发由 Vite 插件提供同源 `/archive`，不需要额外配置（见 `docs/architecture.md`）。

## 3. 部署步骤

R2 上传、CORS、缓存规则、Vercel 环境变量与排障写在仓库的 [`docs/deployment.md`](../../../docs/deployment.md)，此处不再重复。

要点：

- R2 与 Vercel 两条链路独立；数据集改变只需重传数据，换版本目录才需改 `VITE_DATASET_PATH` 并重新部署。
- 前端托管在 Vercel，输出目录 `build/client`，SPA 回退文件是 `__spa-fallback.html`。
- `media-originals/`（495 MB 母带）不要上传到公开桶。

## 4. 维护窗口

| 时间 | 事项 |
| --- | --- |
| 2026-11 完成 | 数据抓取、清洗、媒体下载与优化、R2 发布（已完成） |
| 2026-12 完成 | 补抓最新数据（dump `2026-12-04-11-52`），重建 v2 数据集与发布清单 |
| 2026-12 ~ 2027 | 前端重构、上线、验收 |
| 2027 之后 | 只做依赖安全更新；数据不再变更 |

接口已停服，**不要再尝试抓新数据**；如果发现缺少，只能从已有 dump 重新清洗。

## 5. 风险登记

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| 原始媒体丢失 | 内容不完整 | `media-originals` 至少两处备份（已在本地 495 MB） |
| R2 账号/域名失效 | 站点不可用 | 数据集可由 dump 重建；保存 `upload-manifest.json` 与 sha256 |
| 数据版本被覆盖 | 客户端缓存错乱 | `v2/` 只增不改；结构变化发 `v3/` |
| 视频体积过大 | 移动流量 | 默认不预缓存视频；可按需生成 540p |
| 版权/下架要求 | 合规风险 | `/about` 留联系方式；可快速下线相应媒体 |
| 依赖腐化 | 构建失败 | 锁定版本；归档站不需要频繁升级 |
| 过度设计 | 交付延期 | 严格按 P0 → P1 实现，P2 全部可砍 |

## 6. 交接清单

- [ ] 数据：`data/archive/v2`、`media-originals`、`media-public`、`upload-manifest.json` 位置与校验方式
- [ ] 流水线：`pipeline/*.ts` 的输入输出与正确顺序（见 04）
- [ ] R2：bucket 名、前缀、自定义域、CORS、缓存头
- [ ] 前端：环境变量、路由、数据加载入口、组件结构
- [ ] 文档：本目录 7 份
- [ ] 备份：母带与 dump 的异地副本
- [ ] 下线流程：如何删除 R2 对象、如何撤下站点

## 7. 待决策事项

1. **公开范围**：公开可访问，还是 Cloudflare Access 限权？
2. **SEO**：是否允许搜索引擎收录（影响 `robots.txt` 与 meta）。
3. **视频**：3 个视频是否上线（83 MB 按需）；是否需要 540p。
4. **翻译**：是否要做中文对照层（需要额外生成与校对流程）。
5. **域名**：`data.*` 与站点域名的最终命名。
6. **水印**：是否在图片上加水印（会破坏原图，建议只在页面层面声明）。
7. **是否保留「推荐艺人 / 粉丝列表」**：当前数据集剔除了推荐列表，粉丝列表只在 dump 中。

## 8. 常用命令速查

```bash
# 数据
cd scripts
bun pipeline/build-dataset.ts          # 产出 media.json / 合并 variants
bun pipeline/verify-dataset.ts
bun pipeline/prepare-publish.ts
bun pipeline/publish-r2.ts --bucket replive-archive --dry-run

# 媒体（慢，按需）
bun pipeline/fetch-media.ts --limit 5
bun pipeline/optimize-media.ts --limit 3

# 抓取（仅在接口还活着时）
bun tools/dump-all.ts
```
