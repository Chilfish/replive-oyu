import * as fs from 'node:fs'
import type { IncomingMessage } from 'node:http'
import * as path from 'node:path'
import type { Plugin } from 'vite'

/**
 * dev 模式下的本地归档服务：把 `scripts/data/archive` 按 R2 的目录结构暴露成同源路径，
 * 开发时不需要连线上桶。
 *
 *   /archive/v2/*     → scripts/data/archive/v2/*
 *   /archive/v1/*     → scripts/data/archive/v1/*（旧版本，保留对照）
 *   /archive/media/*  → scripts/data/archive/media-public/*
 *
 * `media-originals`（392 MB 母带）不对外暴露。视频支持 Range，便于拖动进度条。
 */

const CONTENT_TYPES: Record<string, string> = {
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.gif': 'image/gif',
}

interface Mount {
  prefix: string
  dir: string
}

function resolveTarget(pathname: string, mounts: Mount[]): { file: string; cacheControl: string } | null {
  for (const mount of mounts) {
    if (!pathname.startsWith(`${mount.prefix}/`)) continue
    const relative = decodeURIComponent(pathname.slice(mount.prefix.length + 1))
    if (!relative || relative.includes('..')) return null
    return {
      file: path.join(mount.dir, relative),
      // manifest 是唯一需要开发期热更新的入口，其余给短缓存即可
      cacheControl: relative === 'manifest.json' ? 'no-store' : 'public, max-age=3600',
    }
  }
  return null
}

function serveFile(
  req: IncomingMessage,
  res: import('node:http').ServerResponse,
  file: string,
  cacheControl: string,
): void {
  const type = CONTENT_TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream'
  const size = fs.statSync(file).size
  res.setHeader('Content-Type', type)
  res.setHeader('Cache-Control', cacheControl)
  res.setHeader('Accept-Ranges', 'bytes')

  const match = req.headers.range ? /^bytes=(\d*)-(\d*)$/.exec(req.headers.range.trim()) : null
  if (!match) {
    res.setHeader('Content-Length', size)
    fs.createReadStream(file).pipe(res)
    return
  }

  const start = match[1] ? Number(match[1]) : 0
  const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1
  if (start > end || start >= size) {
    res.statusCode = 416
    res.setHeader('Content-Range', `bytes */${size}`)
    res.end()
    return
  }

  res.statusCode = 206
  res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`)
  res.setHeader('Content-Length', end - start + 1)
  fs.createReadStream(file, { start, end }).pipe(res)
}

export function archiveDevServer(archiveDir: string): Plugin {
  const mounts: Mount[] = [
    { prefix: '/archive/v2', dir: path.join(archiveDir, 'v2') },
    // 旧数据集保留挂载，便于对照与回滚；新页面只读 v2。
    { prefix: '/archive/v1', dir: path.join(archiveDir, 'v1') },
    { prefix: '/archive/media', dir: path.join(archiveDir, 'media-public') },
  ]

  return {
    name: 'replive-archive-dev-server',
    apply: 'serve',
    configureServer(server) {
      const missing = mounts.filter((mount) => !fs.existsSync(mount.dir))
      if (missing.length) {
        server.config.logger.warn(
          `[archive] 缺少目录 ${missing.map((mount) => path.relative(process.cwd(), mount.dir)).join('、')}，先跑 bun pipeline/build-dataset.ts`,
        )
      }

      server.middlewares.use((req, res, next) => {
        const pathname = (req.url ?? '/').split('?')[0] ?? '/'
        const target = resolveTarget(pathname, mounts)
        if (!target) {
          next()
          return
        }

        const file =
          fs.existsSync(target.file) && fs.statSync(target.file).isDirectory()
            ? path.join(target.file, 'index.json')
            : target.file

        if (!fs.existsSync(file)) {
          res.statusCode = 404
          res.setHeader('Content-Type', 'text/plain; charset=utf-8')
          res.end(`未找到 ${req.url}`)
          return
        }

        serveFile(req, res, file, target.cacheControl)
      })
    },
  }
}
