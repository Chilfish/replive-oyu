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
| `VITE_DATASET_PATH` | `v1` | 数据集版本路径 |
| `VITE_PUBLIC_MEDIA` | （留空则 `${BASE}/media`） | 媒体根地址，便于分离域名 |

本地开发可直接指向线上 R2 或 `bunx serve scripts/data/archive` 起本地静态服务（注意目录层级要模拟 `/archive/v1`、`/archive/media`）。

## 3. 部署步骤

### 3.1 准备 R2

```bash
wrangler r2 bucket create replive-archive
bun scripts/pipeline/prepare-publish.ts --prefix archive
bun scripts/pipeline/publish-r2.ts --bucket replive-archive --dry-run
bun scripts/pipeline/publish-r2.ts --bucket replive-archive
```

- 绑定自定义域：R2 → Settings → Public access → Custom domain，例如 `data.example.com`。
- Cloudflare 侧开启缓存（橙色云）。
- CORS：若站点不同域，按 `05_delivery.md` 配置；若用 Pages Functions 反代则跳过。
- 建议把 `media-originals/` 放到**私有** bucket（或本地离线保存），不要公开 392 MB 母带。

### 3.2 部署前端

```bash
bun install
bun run build
# Cloudflare Pages：连接仓库后 build command = bun run build, output = dist
```

- SPA 回退：`/* → /index.html`（Pages 默认支持，或 `_redirects` 写 `/* /index.html 200`）。
- 缓存：`index.html` 不缓存，`assets/*` 长期缓存（Vite 自带哈希）。

### 3.3 上线检查

- [ ] `manifest.json` 可访问，`datasetVersion` 与本地一致
- [ ] 首页、房间页、深链 `?m=`、`?d=` 均可直接打开
- [ ] 媒体跨域正常（Network 无 CORS 报错）
- [ ] 移动端真机检查 iOS Safari / Android Chrome
- [ ] 断网后二次访问可用
- [ ] `robots.txt` 与版权声明符合预期

## 4. 维护窗口

| 时间 | 事项 |
| --- | --- |
| 2026-11 完成 | 数据抓取、清洗、媒体下载与优化、R2 发布（已完成） |
| 2026-12 ~ 2027 | 前端重构、上线、验收 |
| 2027 之后 | 只做依赖安全更新；数据不再变更 |

接口已停服，**不要再尝试抓新数据**；如果发现缺少，只能从已有 dump 重新清洗。

## 5. 风险登记

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| 原始媒体丢失 | 内容不完整 | `media-originals` 至少两处备份（已在本地 392 MB） |
| R2 账号/域名失效 | 站点不可用 | 数据集可由 dump 重建；保存 `upload-manifest.json` 与 sha256 |
| 数据版本被覆盖 | 客户端缓存错乱 | `v1/` 只增不改；变更走 `v2/` |
| 视频体积过大 | 移动流量 | 默认不预缓存视频；可按需生成 540p |
| 版权/下架要求 | 合规风险 | `/about` 留联系方式；可快速下线相应媒体 |
| 依赖腐化 | 构建失败 | 锁定版本；归档站不需要频繁升级 |
| 过度设计 | 交付延期 | 严格按 P0 → P1 实现，P2 全部可砍 |

## 6. 交接清单

- [ ] 数据：`data/archive/v1`、`media-originals`、`media-public`、`upload-manifest.json` 位置与校验方式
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
bun pipeline/verify-dataset.ts
bun pipeline/build-dataset.ts
bun pipeline/prepare-publish.ts
bun pipeline/publish-r2.ts --bucket replive-archive --dry-run

# 媒体（慢，按需）
bun pipeline/fetch-media.ts --limit 5
bun pipeline/optimize-media.ts --limit 3

# 抓取（仅在接口还活着时）
bun tools/dump-all.ts
```
