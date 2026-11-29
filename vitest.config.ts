import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '~': fileURLToPath(new URL('./app', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['app/**/*.spec.ts'],
    coverage: {
      provider: 'v8',
      // 门禁范围 = 纯逻辑层（app/lib）。UI 组件与路由不计入，
      // 文件级覆盖率统计文件而非函数，混入 UI 会失真。
      include: ['app/lib/**'],
      // cn 是 tailwind-merge 的薄封装，逻辑由依赖自身覆盖。
      exclude: ['app/lib/utils.ts'],
      thresholds: {
        lines: 55,
        functions: 55,
        statements: 55,
      },
    },
  },
})
