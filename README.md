# Replive 聊天记录归档

声优 Replive 付费聊天记录的只读归档站。数据在构建后由浏览器从 Cloudflare R2 直连，运行时不依赖任何后端。

## 技术栈

- React 19 + React Router v8（`ssr: false`：`/` 与 `/about` 构建期预渲染，其余走 SPA fallback）
- Tailwind CSS v4 + coss / Base UI 组件（`app/components/ui/`）
- Vite 8、TypeScript、Zod（运行时校验归档数据）、TanStack Virtual（时间线虚拟化）

## 快速开始

```bash
bun install
bun run dev             # http://localhost:9080，直接读 scripts/data/archive
```

`bun run dev` 已包含本地归档服务：Vite 插件 `vite/archive-dev-server.ts` 把
`scripts/data/archive` 映射成同源的 `/archive/v2/*`（以及旧版 `/archive/v1/*`）与 `/archive/media/*`，
不需要配置环境变量，也不连线上桶。数据目录缺失时会先构建：

```bash
cd scripts && bun pipeline/build-dataset.ts
```

| 命令 | 作用 |
| --- | --- |
| `bun run dev` | 开发服务器（9080），含本地归档服务 |
| `bun run typecheck` | `react-router typegen && tsc` |
| `bun run lint` | Biome |
| `bun run test` | Vitest（`app/lib/**` 纯逻辑） |
| `bun run build` | 生产构建 + 预渲染 |
| `bun run preview` | 预览构建产物 |

## 环境变量

dev 下无需任何配置。生产构建必须提供 `VITE_ARCHIVE_BASE`，否则页面显示配置提示。

| 变量 | 说明 |
| --- | --- |
| `VITE_ARCHIVE_BASE` | 数据集根，如 `https://data.example.com/archive` |
| `VITE_DATASET_PATH` | 数据集版本目录，默认 `v2` |
| `VITE_PUBLIC_MEDIA` | 媒体根；留空则用 `${VITE_ARCHIVE_BASE}/media` |

部署到 R2 与 Vercel 的完整步骤见 [docs/deployment.md](./docs/deployment.md)。

## 结构

```
app/
  components/ui/        coss / Base UI 原语
  components/shared/    归档站共享组件（时间线、消息行、查看器、搜索）
  lib/archive/          数据层：schema、client、loader、行/统计纯函数
  lib/                  time（JST）、seo、utils
  routes/               页面（routes.ts 集中声明）
  routes.ts
scripts/                抓取与清洗流水线，文档见 scripts/docs/handoff/
```

数据契约与交付细节见 `scripts/docs/handoff/`：`03_data-model.md` 定义字段，`05_delivery.md` 定义 R2 布局与缓存头。

## 数据流

`clientLoader` 在浏览器执行 → `ArchiveClient` 从 R2 取 JSON → Zod 校验 → 页面消费。
同一次会话内客户端实例与已加载数据复用，不重复请求。
