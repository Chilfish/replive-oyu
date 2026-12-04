import type { Message } from './schema'

export interface SearchSegment {
  text: string
  match: boolean
}

export interface SearchHit {
  message: Message
  /** 命中处的完整文本片段，前后各带 `contextCharacters` 个字。 */
  snippet: string
  /** 片段内的命中区间，相对 `snippet` 的下标。 */
  ranges: [number, number][]
}

const CONTEXT_CHARACTERS = 24
const SNIPPET_PARTS = 3
const DEFAULT_LIMIT = 100

/** 不区分大小写的字面匹配，避免把正则元字符带进关键词。 */
function findRanges(haystack: string, needle: string): [number, number][] {
  if (!needle) return []
  const ranges: [number, number][] = []
  const hay = haystack.toLowerCase()
  const target = needle.toLowerCase()
  let index = hay.indexOf(target)
  while (index >= 0) {
    ranges.push([index, index + target.length])
    const next = index + target.length
    index = hay.indexOf(target, next)
    if (ranges.length >= SNIPPET_PARTS) break
  }
  return ranges
}

/** 关键词命中处裁一段上下文，命中词不出现在开头 8 字以内时补一个省略号。 */
function buildSnippet(text: string, ranges: [number, number][]): { snippet: string; ranges: [number, number][] } {
  const first = ranges[0]
  if (!first) return { snippet: '', ranges: [] }

  const start = Math.max(0, first[0] - CONTEXT_CHARACTERS)
  const last = ranges.at(-1) ?? first
  const end = Math.min(text.length, last[1] + CONTEXT_CHARACTERS)
  const prefix = start > 0 ? '…' : ''
  const suffix = end < text.length ? '…' : ''
  const body = text.slice(start, end)

  return {
    snippet: `${prefix}${body}${suffix}`,
    ranges: ranges
      .filter(([begin, finish]) => begin >= start && finish <= end)
      .map(([begin, finish]) => [begin - start + prefix.length, finish - start + prefix.length]),
  }
}

/**
 * 按字面关键词过滤文本消息。结果按时间倒序便于先看到最近的对话，
 * 超出 `limit` 的部分只计数不返回，避免一次渲染上千个条目。
 */
export function searchMessages(
  messages: Message[],
  query: string,
  limit = DEFAULT_LIMIT,
): { hits: SearchHit[]; total: number } {
  const needle = query.trim()
  if (!needle) return { hits: [], total: 0 }

  const hits: SearchHit[] = []
  let total = 0

  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index]
    if (!message?.text) continue
    const ranges = findRanges(message.text, needle)
    if (!ranges.length) continue
    total += 1
    if (hits.length >= limit) continue
    const { snippet, ranges: localRanges } = buildSnippet(message.text, ranges)
    hits.push({ message, snippet, ranges: localRanges })
  }

  return { hits, total }
}

/** 把片段按命中区间切成普通/命中两种文本，片段里已有省略号，不再二次处理。 */
export function splitSegments(snippet: string, ranges: [number, number][]): SearchSegment[] {
  const segments: SearchSegment[] = []
  let cursor = 0
  for (const [begin, end] of ranges) {
    if (begin > cursor) segments.push({ text: snippet.slice(cursor, begin), match: false })
    segments.push({ text: snippet.slice(begin, end), match: true })
    cursor = end
  }
  if (cursor < snippet.length) segments.push({ text: snippet.slice(cursor), match: false })
  return segments
}
