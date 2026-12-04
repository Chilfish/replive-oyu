import type { MediaManifest } from './schema'

const CACHE_NAME = 'replive-media-v1'
const CONCURRENCY = 4

export interface CacheProgress {
  done: number
  total: number
  bytes: number
  failed: number
}

export interface CacheSummary extends CacheProgress {
  /** 已经缓存过、本次跳过的数量。 */
  skipped: number
}

/** 只缓存图片：视频合计 79 MB，不适合整站预取。 */
export function imageUrls(manifest: MediaManifest, srcOf: (path: string) => string): string[] {
  const urls: string[] = []
  for (const entry of manifest.entries) {
    if (entry.kind !== 'message-image') continue
    const variant = entry.variants?.w1600 ?? entry.variants?.w400
    if (variant) urls.push(srcOf(variant.path))
  }
  return urls
}

async function openCache(): Promise<Cache> {
  return caches.open(CACHE_NAME)
}

export async function cachedImageCount(urls: string[]): Promise<number> {
  if (typeof caches === 'undefined') return 0
  const cache = await openCache()
  let count = 0
  for (const url of urls) {
    if (await cache.match(url)) count += 1
  }
  return count
}

export async function clearMediaCache(): Promise<void> {
  if (typeof caches === 'undefined') return
  await caches.delete(CACHE_NAME)
}

async function fetchInto(cache: Cache, url: string): Promise<number> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url} 返回 HTTP ${response.status}`)
  // Cache 只接受请求成功的响应，clone 前先确认状态。
  await cache.put(url, response.clone())
  return (await response.blob()).size
}

/**
 * 逐个预取图片并记录进度。点第二次是增量补齐；单张失败只计数，不中断其余下载。
 */
export async function cacheImages(
  urls: string[],
  onProgress: (progress: CacheProgress) => void,
): Promise<CacheSummary> {
  const summary: CacheSummary = {
    done: 0,
    total: urls.length,
    bytes: 0,
    failed: 0,
    skipped: 0,
  }
  if (typeof caches === 'undefined') {
    onProgress(summary)
    return summary
  }

  const cache = await openCache()
  const pending: string[] = []
  for (const url of urls) {
    if (await cache.match(url)) summary.skipped += 1
    else pending.push(url)
  }
  summary.done = summary.skipped
  onProgress({ ...summary })

  let cursor = 0
  async function worker(): Promise<void> {
    while (cursor < pending.length) {
      const url = pending[cursor++]
      if (!url) return
      try {
        summary.bytes += await fetchInto(cache, url)
      } catch {
        summary.failed += 1
      }
      summary.done += 1
      onProgress({ ...summary })
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, worker))
  return summary
}
