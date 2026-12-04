import { useState } from 'react'
import {
  Command,
  CommandDialog,
  CommandDialogPopup,
  CommandEmpty,
  CommandFooter,
  CommandInput,
  CommandItem,
  CommandList,
} from '~/components/ui/command'
import { Kbd, KbdGroup } from '~/components/ui/kbd'
import type { Message } from '~/lib/archive/schema'
import type { SearchHit } from '~/lib/archive/search'
import { searchMessages, splitSegments } from '~/lib/archive/search'
import { dateShort, jstTime } from '~/lib/time'

interface SearchPanelProps {
  open: boolean
  onClose: () => void
  onSelect: (message: Message) => void
  messages: Message[]
}

/**
 * 搜索用 coss Command。命中数据由 `searchMessages` 算出，过滤仍交给 Base UI：
 * items 传进 Root，CommandList 用渲染函数接收过滤后的子集，不在外部 map 全量。
 * Base UI 用 Collator 做不区分大小写的包含匹配，与这里的字面匹配口径一致。
 */
export function SearchPanel({ open, onClose, onSelect, messages }: SearchPanelProps) {
  const [query, setQuery] = useState('')
  const { hits, total } = searchMessages(messages, query)
  const items = hits.map((hit) => ({
    value: hit.message.id,
    label: hit.message.text ?? '',
    hit,
  }))

  function handleOpenChange(value: boolean) {
    if (!value) {
      setQuery('')
      onClose()
    }
  }

  return (
    <CommandDialog onOpenChange={handleOpenChange} open={open}>
      <CommandDialogPopup>
        <Command items={items} onValueChange={setQuery} value={query}>
          <CommandInput placeholder="搜索消息文本" />
          <CommandEmpty>没有匹配的消息。</CommandEmpty>
          <CommandList>
            {(item: (typeof items)[number]) => <SearchRow hit={item.hit} onSelect={onSelect} onClose={onClose} />}
          </CommandList>
          <CommandFooter>
            <span>{total ? `${total} 条结果` : '输入关键词开始检索'}</span>
            <span className="flex items-center gap-1.5">
              <KbdGroup>
                <Kbd>↑</Kbd>
                <Kbd>↓</Kbd>
              </KbdGroup>
              选择
              <Kbd>Esc</Kbd>
              关闭
            </span>
          </CommandFooter>
        </Command>
      </CommandDialogPopup>
    </CommandDialog>
  )
}

function SearchRow({
  hit,
  onSelect,
  onClose,
}: {
  hit: SearchHit
  onSelect: (message: Message) => void
  onClose: () => void
}) {
  const { message, snippet, ranges } = hit
  return (
    <CommandItem
      className="items-start py-2"
      onClick={() => {
        onSelect(message)
        onClose()
      }}
      value={message.id}
    >
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-muted-foreground text-xs tabular-nums">
          {dateShort(message.date)} {jstTime(message.ts)}
        </span>
        <span className="text-[15px]/[1.6]">
          {splitSegments(snippet, ranges).map((segment, index) =>
            segment.match ? (
              <mark className="rounded-[3px] bg-warning/24 px-0.5 text-foreground" key={`${index}-${segment.text}`}>
                {segment.text}
              </mark>
            ) : (
              <span key={`${index}-${segment.text.slice(0, 6)}`}>{segment.text}</span>
            ),
          )}
        </span>
      </span>
    </CommandItem>
  )
}
