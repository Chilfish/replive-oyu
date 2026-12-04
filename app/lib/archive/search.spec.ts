import { describe, expect, it } from 'vitest'
import type { Message } from './schema'
import { searchMessages, splitSegments } from './search'

function message(id: string, text: string | undefined, ts: number, type: Message['type'] = 'text'): Message {
  return {
    id,
    roomId: 'r',
    senderId: 's',
    type,
    text,
    createdAt: '',
    date: '2025-04-18',
    ts,
  }
}

const MESSAGES: Message[] = [
  message('a', 'タイのランチン', 1),
  message('b', '全然関係ない話', 2),
  message('c', 'もう一度タイに行きたい', 3),
  message('d', undefined, 4, 'image'),
]

describe('searchMessages', () => {
  it('searchMessages_emptyQuery_returnsNothing', () => {
    expect(searchMessages(MESSAGES, '   ')).toEqual({ hits: [], total: 0 })
  })

  it('searchMessages_textMatch_returnsNewestFirst', () => {
    const { hits } = searchMessages(MESSAGES, 'タイ')
    expect(hits.map((hit) => hit.message.id)).toEqual(['c', 'a'])
  })

  it('searchMessages_caseInsensitive', () => {
    const items = [message('x', 'Hello WORLD', 1)]
    expect(searchMessages(items, 'world').hits).toHaveLength(1)
  })

  it('searchMessages_imageWithoutText_isSkipped', () => {
    const { total } = searchMessages(MESSAGES, 'タイ')
    expect(total).toBe(2)
  })

  it('searchMessages_limit_reportsTotalBeyondShown', () => {
    const items = Array.from({ length: 5 }, (_, index) => message(`m${index}`, 'タイ', index))
    const { hits, total } = searchMessages(items, 'タイ', 2)
    expect(hits).toHaveLength(2)
    expect(total).toBe(5)
  })

  it('searchMessages_longText_snippetHasEllipsisAndLocalRange', () => {
    const long = `${'あ'.repeat(60)}タイ${'い'.repeat(60)}`
    const { hits } = searchMessages([message('x', long, 1)], 'タイ')
    const hit = hits[0]
    expect(hit?.snippet.startsWith('…')).toBe(true)
    expect(hit?.snippet.endsWith('…')).toBe(true)
    const [begin, end] = hit?.ranges[0] ?? [0, 0]
    expect(hit?.snippet.slice(begin, end)).toBe('タイ')
  })

  it('searchMessages_textShorterThanContext_hasNoEllipsis', () => {
    const { hits } = searchMessages([message('x', 'タイ', 1)], 'タイ')
    expect(hits[0]?.snippet).toBe('タイ')
    expect(hits[0]?.ranges).toEqual([[0, 2]])
  })

  it('searchMessages_regexMetacharacters_treatedLiterally', () => {
    const items = [message('x', '价格是 100$ (含税)', 1), message('y', '别的', 2)]
    expect(searchMessages(items, '(含税)').hits.map((hit) => hit.message.id)).toEqual(['x'])
  })
})

describe('splitSegments', () => {
  it('splitSegments_twoRanges_alternatesPlainAndMatch', () => {
    const segments = splitSegments('aタイbタイc', [
      [1, 3],
      [4, 6],
    ])
    expect(segments).toEqual([
      { text: 'a', match: false },
      { text: 'タイ', match: true },
      { text: 'b', match: false },
      { text: 'タイ', match: true },
      { text: 'c', match: false },
    ])
  })

  it('splitSegments_noRanges_returnsSinglePlainSegment', () => {
    expect(splitSegments('abc', [])).toEqual([{ text: 'abc', match: false }])
  })
})
