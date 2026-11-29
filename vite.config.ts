import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { reactRouter } from '@react-router/dev/vite'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { archiveDevServer } from './vite/archive-dev-server.js'

const root = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  plugins: [
    tailwindcss(),
    reactRouter(),
    // dev 下把 scripts/data/archive 映射到 /archive/*，与 R2 结构一致
    archiveDevServer(path.resolve(root, 'scripts/data/archive')),
  ],
  server: {
    port: 9080,
    host: true,
  },
  resolve: {
    alias: {
      '~': path.resolve(root, 'app'),
    },
  },
})
