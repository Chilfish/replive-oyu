import type { Config } from '@react-router/dev/config'

const config: Config = {
  // 归档数据由客户端直连 R2，页面本身在构建期预渲染，运行时没有后端。
  ssr: false,
  prerender: ['/', '/about'],
}

export default config
