import { ArchiveClient } from './client'
import { getArchiveConfig } from './config'

let cached: ArchiveClient | null = null

/** 浏览器内共用一个客户端，导航时不重复构造。 */
export function createArchiveClient(): ArchiveClient | null {
  cached ??= (() => {
    const config = getArchiveConfig()
    return config ? new ArchiveClient(config) : null
  })()
  return cached
}
