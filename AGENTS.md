# AGENTS.md

Replive 聊天记录归档站。React Router v8（`ssr: false` 静态构建）+ Tailwind v4 + coss/Base UI。
数据只在构建后由浏览器从 R2 直连，运行时没有后端；仓库内 `scripts/` 是抓取与清洗流水线。

```bash
bun install
bun run dev        # 9080，需要 .env 里的 VITE_ARCHIVE_BASE
bun run typecheck  # react-router typegen && tsc
bun run lint       # biome
bun run test       # vitest
bun run build      # 预渲染 / 与 /about，其余走 SPA fallback
```

## 强制规范

1. **文档先行**：方案先写进 `docs/`，改文档同步改索引。
2. **文档即事实**：路径、命令、路由、字段名与代码一致；未做的写 `docs/planning/backlog.md`。
3. **验证必须能失败**：测试在实现被改坏时要变红；禁止空跑、全 `skip`、源码扫描冒充行为断言。
4. **不复述**：同一规则只留一处，发现矛盾先修再新增。
5. **文案照 `docs/writing-style.md`**：写事实与做法，不堆形容词。

## 不可协商的技术约束

- **颜色只用 Token**：`bg-background`、`text-muted-foreground`、`border-input`；不写 `#fff`、`rgb()`、`bg-[#...]`。
- **组件来自原语**：交互用 `~/components/ui/`（coss / Base UI），不手写弹层、下拉、日历、命令面板。
- **列表过滤交给原语**：`Command` / `Autocomplete` 的 `CommandList` 用渲染函数接收过滤后的子集，不要自己 `map` 全量。
- **导航用 Router API**：`<Link>` / `navigate()`；只有外部资源用 `<a href>`。
- **数据路径三态**：loading（Skeleton）/ empty / error + 重试。
- **浏览器 API 只在 effect 或客户端代码中读取**；SPA 构建下 `clientLoader` 即客户端边界。
- **数据只读**：页面不直接 `fetch`，统一走 `app/lib/archive/client.ts`，返回 zod 校验后的对象。
- **解释不进界面**：界面不写统计口径、不复述标题；需要脚注才说得清的数字先从这一屏删掉。

## 维护本文件

- 控制在 60 行内；新增前先判断归属：根文件 / `docs/` / skill。
- 同类错误出现第二次才加规则；模型能自己做对后删除。
- 目录树、依赖清单、完整反模式表不回到根文件。
