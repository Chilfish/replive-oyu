export interface ArchiveConfig {
  base: string
  dataset: string
  media?: string
}

/**
 * dev 下 Vite 中间件把 `scripts/data/archive` 暴露在同源 `/archive`，
 * 所以开发时不需要配置任何环境变量，也不依赖线上桶。
 * 生产构建必须显式提供 `VITE_ARCHIVE_BASE`，避免把本地路径打进产物。
 */
function devBase(): string {
  return `${window.location.origin}/archive`
}

/** 运行期配置；生产环境缺少 base 时返回 null，页面给出配置提示。 */
export function getArchiveConfig(): ArchiveConfig | null {
  const env = import.meta.env
  const base = env.VITE_ARCHIVE_BASE || (import.meta.env.DEV ? devBase() : '')
  if (!base)
    return null
  return {
    base: base.replace(/\/+$/, ''),
    dataset: env.VITE_DATASET_PATH || 'v1',
    media: env.VITE_PUBLIC_MEDIA || undefined,
  }
}
