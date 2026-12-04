# 部署

前端部署到 Vercel，数据部署到 Cloudflare R2。两条链路独立：换前端不用动数据，换数据不用改前端代码，只有改版本目录时才要重新部署。

```
scripts/data/archive/<version> + media-public
        │  prepare-publish → publish-r2
        ▼
R2  <bucket>/archive/<version>/*、/archive/media/*
        ▲
        │  浏览器直连（fetch + Range）
Vercel  build/client                                 ← 站点域名
```

本文的域名与桶名是示例值，按实际配置替换：

| 用途 | 示例值 | 约束 |
| --- | --- | --- |
| 站点域名 | `replive-oyu.chilfish.top` | 在 Vercel 项目上绑定；`app/lib/seo.ts` 的 `siteConfig.url` 应与之同步 |
| 数据域名 | `data.chilfish.top` | R2 自定义域，必须在同一 Cloudflare 账号的 zone 下 |
| 桶名 | `replive-archive` | 任意，后续命令保持一致 |

> CORS 的 `origins` 必须写**站点真实访问域**，`replive-oyu.chilfish.top` 与 `replive-oyu.vercel.app` 都要列进去；少写会让浏览器拦截 `<domain>/archive/v2/manifest.json` 的 fetch。

站点与数据分属两个域名时，必须配置 CORS（第 3.4 节）。若把数据反代到站点同源路径下，可以省掉 CORS，但要自己维护一层反代，本文不采用。

R2 对象布局、缓存头、CORS 的完整约定见 [05_delivery.md](../scripts/docs/handoff/05_delivery.md)。本文只写可执行的步骤与判断依据。

## 1. 前置

| 工具 | 版本 | 用途 |
| --- | --- | --- |
| Bun | 1.4 | 构建、流水线 |
| Wrangler | 4 | 建桶、传对象、绑域名、配 CORS |
| Vercel | 账号 + 仓库 | 前端托管 |

```bash
bun install
wrangler login      # 或设置 CLOUDFLARE_API_TOKEN
wrangler whoami
```

Wrangler 4 的 `r2 object put` 默认写**本地模拟存储**（`.wrangler/state`），不加 `--remote` 会显示上传成功但桶里什么都没有。`publish-r2.ts` 已带上该参数；手敲命令时不要漏。

## 2. 版本目录

R2 路径里的版本段、前端 `VITE_DATASET_PATH`、本地数据集目录名三者必须是同一个值。

```
scripts/data/archive/v2      ← 本地目录名
archive/v2/manifest.json     ← R2 键
VITE_DATASET_PATH=v2         ← 前端请求的路径
```

当前默认是 `v2`：前端 `app/lib/archive/config.ts` 的兜底值、`.env.example`、以及
`build-dataset` / `fetch-media` / `optimize-media` / `verify-dataset` / `prepare-publish` 的默认目录都是 `v2`。

```bash
# v2（默认）
bun pipeline/verify-dataset.ts
bun pipeline/prepare-publish.ts --prefix archive

# v1（对照与回滚）
bun pipeline/verify-dataset.ts v1
bun pipeline/prepare-publish.ts --prefix archive --dataset v1
```

版本参数支持简写：`--dataset v2` 等价于 `scripts/data/archive/v2`，与当前工作目录无关；也可以传绝对路径或普通相对路径。

`v1` 与 `v2` 的对象键不同，可以同时存在。前端指向哪个版本就读哪个，回滚只需改 `VITE_DATASET_PATH`。

## 3. 准备 R2

### 3.1 建桶

```bash
wrangler r2 bucket create replive-archive
```

桶名可改，后续 `--bucket` 与之保持一致。

### 3.2 上传数据

对象键与本地目录一一对应：

| 本地目录 | R2 键 | 内容 |
| --- | --- | --- |
| `scripts/data/archive/v2` | `archive/v2/…` | 13 个 JSON，约 1.7 MB |
| `scripts/data/archive/media-public` | `archive/media/…` | WebP / MP4，359 个文件，约 101.5 MB |

```bash
cd scripts

bun pipeline/verify-dataset.ts                     # 计数、唯一性、引用、sha256
bun pipeline/prepare-publish.ts --prefix archive   # 重新生成上传清单
bun pipeline/publish-r2.ts --bucket replive-archive --dry-run
bun pipeline/publish-r2.ts --bucket replive-archive --public-base https://data.chilfish.top
```

- `prepare-publish` 读磁盘，`publish-r2` 上传前重新核对 `bytes` 与 `sha256`；不一致说明清单过期（数据集重建后没重跑），会直接拒绝上传。
- 传 `--public-base`（或设环境变量 `R2_PUBLIC_BASE`）时，每个对象上传后按 `Content-Length` 核对远端字节数：wrangler 偶发返回 0 却没落对象，这一步能发现并按对象重试。大文件（视频 mp4）尤其需要。
- 上传清单覆盖 `media-public` 的全部文件，与数据集版本无关。`media-originals`（母带，495 MB）**不要上传**。
- 上传是逐对象的 `wrangler r2 object put`，372 个对象意味着 372 次进程调用，首次通常要十几分钟。中断后重跑即可，已存在的对象会被覆盖，不会产生重复。
- 上传在 `--dry-run` 下只打印命令，可先核对 key 与缓存头。

对象元数据由清单写入，不需要手工设置：

| 对象 | Content-Type | Cache-Control |
| --- | --- | --- |
| `archive/<version>/manifest.json` | `application/json; charset=utf-8` | `public, max-age=300` |
| 其它 `archive/<version>/*.json` | 同上 | `public, max-age=31536000, immutable` |
| `archive/media/*.webp` | `image/webp` | 同上 |
| `archive/media/*.mp4` | `video/mp4` | 同上 |

JSON 以未压缩的 UTF-8 上传，由 Cloudflare 在边缘压缩；不要自己传 `.gz` 再设 `Content-Encoding`。单对象最大值 71 MB，低于 Wrangler 315 MB 的上限。

### 3.3 绑自定义域

```bash
wrangler r2 bucket domain add replive-archive \
  --domain data.chilfish.top \
  --zone-id <ZONE_ID>
```

- Zone ID 在 Cloudflare 控制台对应域名的 Overview 页右侧，`wrangler` 不提供查询。
- 状态从 `Initializing` 变为 `Active` 后域名可用，通常几分钟。
- 不要用 `r2.dev` 子域做生产地址：有限速，且没有缓存与访问控制。
- 绑上自定义域后桶即公开可读；母带不在桶里，不会暴露。

### 3.4 CORS

站点与数据不同源，必须配 CORS，否则 `fetch` 取 JSON 和预缓存图片都会被浏览器拦下。

`cors.json`（Wrangler 只接受这种小写嵌套格式，AWS 的 `AllowedOrigins` 会被拒）：

```json
{
  "rules": [
    {
      "allowed": {
        "origins": ["https://replive-oyu.chilfish.top"],
        "methods": ["GET", "HEAD"],
        "headers": ["*"]
      },
      "exposeHeaders": ["ETag", "Content-Length", "Content-Range"],
      "maxAgeSeconds": 86400
    }
  ]
}
```

```bash
wrangler r2 bucket cors set replive-archive --file cors.json
wrangler r2 bucket cors list replive-archive
```

预览部署在 `*.vercel.app`，与生产域不同源。要预览也能取数，把预览域加进 `origins`。
本地 dev 想直连线上桶时，把 `http://localhost:9080`、`http://localhost:9081` 也加进去（当前桶已包含这两个）。

改过 CORS 后，已缓存对象不会带新响应头；到控制台 Purge 该主机名的缓存。

### 3.5 缓存规则

Cloudflare 默认只按扩展名缓存，HTML 与 JSON 不缓存。不配规则时，每次打开页面都会回源 R2：不收出口流量费，但首屏变慢。

给数据域加一条 Cache Rule：

- 条件：`Hostname equals data.chilfish.top` 且 `URI Path starts with /archive/`
- Cache eligibility：`Eligible for cache`
- Edge TTL：`Use cache-control header if present`

这样 `manifest.json` 按 5 分钟缓存，其余数据与媒体按 `immutable` 长期缓存，缓存行为完全由对象自带的 `Cache-Control` 决定。

## 4. 配置 Vercel

### 4.1 项目设置

| 项 | 值 | 来源 |
| --- | --- | --- |
| Framework Preset | `Other` | 由 `vercel.json` 的 `framework: null` 指定 |
| Build Command | `bun run build` | `vercel.json` |
| Output Directory | `build/client` | `vercel.json` |
| Install Command | 默认 | 仓库有 `bun.lock`，Vercel 走 `bun install` |

`build/server` 是预渲染的中间产物，不发布。

### 4.2 环境变量

Project Settings → Environment Variables，Production 与 Preview 都要设置：

| 变量 | 值 |
| --- | --- |
| `VITE_ARCHIVE_BASE` | `https://data.chilfish.top/archive` |
| `VITE_DATASET_PATH` | `v2` |
| `VITE_PUBLIC_MEDIA` | 留空 |

规则：

- `VITE_*` 在构建时内联进客户端 JS，不是运行时读取。改完必须 Redeploy，否则线上仍是旧地址。
- `VITE_ARCHIVE_BASE` 指向**数据集根**，要含 `/archive`，且结尾不带 `/`。少写 `/archive` 会让所有数据 404。
- 缺 `VITE_ARCHIVE_BASE` 时构建照常成功，页面显示配置提示。这是唯一一个「配置错了也不报红灯」的变量，上线检查必须看页面。
- `VITE_PUBLIC_MEDIA` 留空时媒体地址为 `${VITE_ARCHIVE_BASE}/media`；只有媒体换域名才需要填。

### 4.3 路由与缓存头

#### 首次部署（CLI）

项目首次部署用 CLI 走一遍即可，之后交给 Git 集成：

```bash
cd /i/dev/replive

# 1) 关联到已有项目（会生成 .vercel/ 与 .env.local，均已在 gitignore）
vercel link --project replive-oyu --scope chilfishes --yes

# 2) 生产环境变量（VITE_* 构建时内联，改完要重新部署）
printf 'https://data.chilfish.top/archive' | vercel env add VITE_ARCHIVE_BASE production
printf 'v2' | vercel env add VITE_DATASET_PATH production

# 3) 部署
vercel deploy --prod --yes
```

注意事项：

- `.vercelignore` 排除 `scripts/data`（约 650 MB 的 dump/母带/数据集），Vercel 上只做构建，不需要这些产物。
- 部署出来的是带保护的预览域（Vercel Authentication）；自定义域 `replive-oyu.chilfish.top` 与 `replive-oyu.vercel.app` 才是公开入口。
- 改完 CORS 后若浏览器仍报 blocked，先确认 `origins` 里是**当前访问域**（`-git-*` 预览域也算独立 origin）。

`vercel.json`：

- `rewrites`：`/(.*)` → `/__spa-fallback.html`。这是 React Router `ssr: false` + `prerender: ['/', '/about']` 的固定产物名，不能改成 `index.html`——`index.html` 只是首页的预渲染结果。
- 静态文件优先于 rewrite：`/assets/*`、`/about/`、`/manifest.webmanifest` 都按文件命中，其余路径才回退。
- `headers`：`/assets/(.*)` 设一年 `immutable`。

`/` 与 `/about` 是独立预渲染页面，可被收录；`__spa-fallback.html` 带 `noindex, nofollow`，深链页面不会被收录。

## 5. 上线检查

```bash
# 数据集入口：200 + JSON 类型 + 5 分钟缓存
curl -sI https://data.chilfish.top/archive/v2/manifest.json

# 跨域头：必须带 Origin 才有响应头
curl -sI -H "Origin: https://replive-oyu.chilfish.top" \
  https://data.chilfish.top/archive/v2/manifest.json | grep -i access-control

# 视频 Range：拖动进度条依赖 206
curl -sI -H "Range: bytes=0-1023" \
  https://data.chilfish.top/archive/media/<key>-720.mp4
```

浏览器逐项确认：

- [ ] 首页显示消息数与天数，没有「缺少 `VITE_ARCHIVE_BASE`」提示
- [ ] 进入房间，时间线、日期跳转、统计页、媒体页可用
- [ ] 图片能看大图，视频能播放并拖动进度条
- [ ] Network 没有 CORS 报错；`manifest.json` 第二次刷新不再回源
- [ ] 深链 `https://replive-oyu.chilfish.top/r/<roomId>/stats` 直接打开正常
- [ ] 手机 Safari / Chrome 检查滚动与布局
- [ ] `/about` 的版权与联系说明正确，`public/robots.txt` 与 `app/lib/seo.ts` 的站点地址都是真实域名

## 6. 更新数据

数据不可变，路径即版本。

```bash
cd scripts
bun pipeline/build-dataset.ts --out v2
bun pipeline/verify-dataset.ts v2
bun pipeline/prepare-publish.ts --prefix archive
bun pipeline/publish-r2.ts --bucket replive-archive
```

覆盖已有版本目录后，访问过站点的浏览器会因 `immutable` 继续读到旧 JSON，直到缓存失效。两种做法：

| 做法 | 操作 | 适用 |
| --- | --- | --- |
| 覆盖 + 清缓存 | 传完 Purge `data.chilfish.top` 的 `/archive/v2/*` | 小修正，能接受短时不一致 |
| 新版本目录（推荐） | 输出到 `v3`，传 `archive/v3/`，Vercel 改 `VITE_DATASET_PATH=v3` 后重新部署 | 正式更新，可随时把变量改回上一版本回滚 |

媒体按内容哈希命名，内容不变时重复上传无副作用。

## 7. 回滚与下线

- 前端：Vercel Deployments 里选上一个部署 → Instant Rollback。
- 数据：把 `VITE_DATASET_PATH` 指回旧版本目录并重新部署；`manifest.json` 只缓存 5 分钟，切换会自然生效。
- 上传补漏：脚本报成功后仍可抽查 `curl -sI https://data.chilfish.top/archive/media/<key>-720.mp4`；缺对象时重跑 `publish-r2 --no-verify --public-base ...`（只重传全部，幂等）。
- 下线：Vercel 删除项目；R2 删除 `archive/` 前缀。母带在别处另有备份，不受影响。

## 8. 排障

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| 首页提示缺少 `VITE_ARCHIVE_BASE` | 变量未设置，或设置后没重新部署 | 设置变量后 Redeploy |
| 传完 `publish-r2` 说成功，桶里没有对象 | Wrangler 4 默认写本地 | 确认命令带 `--remote`（脚本已带）；再用 `--public-base` 逐个核对 |
| 大文件（mp4）报成功但线上 404 | wrangler 返回 0 却未落对象 | 重跑 `publish-r2 --public-base <域>`，脚本会按字节数发现并重试 |
| dev 下页面 500，日志 `jsxDEV is not a function` | react-router dev 默认 SSR 入口在部分环境下解析到 prod jsx-runtime | `--mode development` 启动，或直接 `bun run build`（预渲染正常） |
| `manifest.json` 404 | `VITE_ARCHIVE_BASE` 少了 `/archive`，或版本段与桶内不一致 | 改为 `https://<域>/archive`，核对 `VITE_DATASET_PATH` |
| 控制台 CORS 报错 | 桶没配 CORS，或 `origins` 与站点域不完全一致（协议、端口都算） | 按 3.4 配置，改完 Purge |
| 数据已更新，页面还是旧的 | `archive/<版本>/*.json` 是 `immutable` | 换新版本目录，或 Purge 该版本路径 |
| 图片/视频 404 | `media.json` 里的 variants 指向未上传的文件 | 重跑 `prepare-publish`，核对对象数 |
| 深链刷新 404 | `vercel.json` 的 rewrite 目标写成了 `/index.html` | 改回 `/__spa-fallback.html` |
| install 阶段失败，报 `not a git repository` | Vercel CLI 部署不带 `.git`，`postinstall` 的 `lefthook install` 失败 | 脚本已改为 `lefthook install || true` |
| 视频能播放但拖不动 | 未走自定义域，或有规则改写了响应头 | 确认经自定义域访问；R2 原生支持 Range |
