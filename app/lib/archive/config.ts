export interface ArchiveConfig {
  base: string
  dataset: string
  media?: string
}

/** 运行期配置来自构建环境变量；缺 base 时页面给出配置提示，不猜默认地址。 */
export function getArchiveConfig(): ArchiveConfig | null {
  const env = import.meta.env
  const base = env.VITE_ARCHIVE_BASE
  if (!base)
    return null
  return {
    base: base.replace(/\/+$/, ''),
    dataset: env.VITE_DATASET_PATH || 'v1',
    media: env.VITE_PUBLIC_MEDIA || undefined,
  }
}
