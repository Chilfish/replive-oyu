import type { MetaDescriptor } from 'react-router'

/** 站点级 SEO 默认配置。 */
export const siteConfig = {
  name: 'Replive Archive',
  shortName: 'Replive',
  description: '声优 Replive 付费聊天记录的只读归档，非官方存档。',
  url: 'https://replive.chilfish.top',
  ogImage: '/og-image.png',
  twitterHandle: '',
  locale: 'zh_CN',
  themeColor: '#f5f9fb',
  backgroundColor: '#f5f9fb',
} as const

/** 搜索结果标题的显示上限。 */
export const TITLE_MAX_LENGTH = 60

/** 把页面标题收在 `maxLength` 以内，超出时以省略号结尾，优先在词边界断开。 */
export function truncateTitle(title: string, maxLength = TITLE_MAX_LENGTH): string {
  if (title.length <= maxLength)
    return title

  const head = title.slice(0, maxLength - 1)
  const boundary = Math.max(
    head.lastIndexOf(' '),
    head.lastIndexOf('—'),
    head.lastIndexOf('·'),
    head.lastIndexOf('、'),
    head.lastIndexOf('，'),
  )

  return `${(boundary > maxLength / 2
    ? head.slice(0, boundary)
    : head).trimEnd()}…`
}

/** 生成标准的页面标题（"页面名 — 站点名"），并收在 `TITLE_MAX_LENGTH` 内。 */
export function generateTitle(pageTitle?: string): string {
  if (!pageTitle)
    return siteConfig.name
  return truncateTitle(`${pageTitle} — ${siteConfig.name}`)
}

export interface SEOMetaInput {
  title?: string
  description?: string
  canonical?: string
  ogImage?: string
  noIndex?: boolean
  jsonLd?: Record<string, unknown> | Record<string, unknown>[]
}

/** 生成一组标准 SEO meta 标签（React Router 的 `meta` 导出可直接返回）。 */
export function generateSEOMeta(input: SEOMetaInput = {}): MetaDescriptor[] {
  const {
    title,
    description = siteConfig.description,
    canonical,
    ogImage = siteConfig.ogImage,
    noIndex = false,
    jsonLd,
  } = input

  const pageTitle = generateTitle(title)
  const pageUrl = canonical ? `${siteConfig.url}${canonical}` : siteConfig.url
  const imageUrl = ogImage.startsWith('http') ? ogImage : `${siteConfig.url}${ogImage}`

  const meta: MetaDescriptor[] = [
    { title: pageTitle },
    { name: 'description', content: description },
    { property: 'og:title', content: pageTitle },
    { property: 'og:description', content: description },
    { property: 'og:type', content: canonical ? 'article' : 'website' },
    { property: 'og:url', content: pageUrl },
    { property: 'og:image', content: imageUrl },
    { property: 'og:site_name', content: siteConfig.name },
    { property: 'og:locale', content: siteConfig.locale },
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: pageTitle },
    { name: 'twitter:description', content: description },
    { name: 'twitter:image', content: imageUrl },
    { name: 'robots', content: noIndex ? 'noindex, nofollow' : 'index, follow' },
  ]

  if (canonical)
    meta.push({ tagName: 'link', rel: 'canonical', href: pageUrl } satisfies MetaDescriptor)
  if (jsonLd)
    meta.push({ 'script:ld+json': jsonLd } satisfies MetaDescriptor)

  return meta
}
