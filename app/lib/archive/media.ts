import { indexMedia } from './client'
import { createArchiveClient } from './get-client'
import type { MediaEntry, MediaManifest, MediaVariant } from './schema'

export interface MediaTools {
  entryOf: (url: string | undefined) => MediaEntry | undefined
  src: (entry: MediaEntry | undefined, variant: MediaVariant) => string | undefined
  /** 变体相对路径 → 公开地址，供批量缓存使用。 */
  pathSrc: (path: string) => string
}

/** 由 media 清单构造「原始 URL ↔ 公开地址」的解析器。 */
export function createMediaTools(manifest: MediaManifest | null): MediaTools {
  const client = createArchiveClient()
  const byUrl = indexMedia(manifest)
  const mediaBase = client?.mediaBase ?? ''
  return {
    entryOf: (url) => (url ? byUrl.get(url) : undefined),
    src: (entry, variant) => client?.mediaSrc(entry, variant),
    pathSrc: (path) => `${mediaBase}/${path.replace(/^media\//, '')}`,
  }
}
