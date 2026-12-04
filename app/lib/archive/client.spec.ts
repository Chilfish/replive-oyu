import { describe, expect, it } from 'vitest'
import { ArchiveClient, indexMedia } from './client'
import type { MediaManifest } from './schema'

describe('ArchiveClient URL 拼接', () => {
  it('mediaSrc_variantPathWithMediaPrefix_dedupesMediaSegment', () => {
    // Given：mediaBase 已含 /archive/media，variants.path 仍带 media/ 前缀
    const client = new ArchiveClient({ base: 'https://d.example.com/archive', dataset: 'v1' })
    const entry = {
      key: 'k',
      url: 'u',
      kind: 'avatar' as const,
      ref: 'r',
      master: 'm',
      publicBytes: 1,
      variants: { w256: { path: 'media/k-256.webp', bytes: 1 } },
    }
    // When
    const src = client.mediaSrc(entry, 'w256')
    // Then
    expect(src).toBe('https://d.example.com/archive/media/k-256.webp')
  })

  it('mediaSrc_missingVariant_returnsUndefined', () => {
    const client = new ArchiveClient({ base: 'https://d.example.com/archive', dataset: 'v1' })
    expect(client.mediaSrc(undefined, 'w400')).toBeUndefined()
  })

  it('constructor_trailingSlashes_normalized', () => {
    const client = new ArchiveClient({ base: 'https://d.example.com/archive/', dataset: '/v1/' })
    expect(client.dataset).toBe('https://d.example.com/archive/v1')
  })

  it('constructor_customMediaBase_usedAsIs', () => {
    const client = new ArchiveClient({
      base: 'https://d.example.com/archive',
      dataset: 'v1',
      media: 'https://media.example.com/',
    })
    expect(client.mediaBase).toBe('https://media.example.com')
  })
})

describe('indexMedia', () => {
  it('indexMedia_manifest_returnsMapKeyedByOriginalUrl', () => {
    const manifest: MediaManifest = {
      total: 1,
      publicBytes: 10,
      entries: [
        {
          key: 'k',
          url: 'https://orig/1.jpeg',
          kind: 'message-image',
          ref: 'msg',
          master: 'm',
          publicBytes: 10,
        },
      ],
    }
    expect(indexMedia(manifest).get('https://orig/1.jpeg')?.key).toBe('k')
  })

  it('indexMedia_null_returnsEmptyMap', () => {
    expect(indexMedia(null).size).toBe(0)
  })
})
