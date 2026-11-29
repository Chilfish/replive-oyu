import type { Message } from '~/lib/archive/schema'
import {
  Command,
  CommandDialog,
  CommandDialogPopup,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from '~/components/ui/command'
import { dateShort, jstTime } from '~/lib/time'

interface SearchPanelProps {
  open: boolean
  onClose: () => void
  onSelect: (message: Message) => void
  messages: Message[]
}

interface SearchItem {
  value: string
  label: string
  message: Message
}

/**
 * 搜索用 coss Command。过滤由 Base UI 完成：
 * items 交给 Root，CommandList 用渲染函数接收过滤后的子集，不能自己 map。
 */
export function SearchPanel({ open, onClose, onSelect, messages }: SearchPanelProps) {
  const items: SearchItem[] = messages
    .filter(message => message.text)
    .map(message => ({ value: message.id, label: message.text ?? '', message }))

  return (
    <CommandDialog onOpenChange={value => !value && onClose()} open={open}>
      <CommandDialogPopup>
        <Command items={items}>
          <CommandInput placeholder="搜索消息文本" />
          <CommandEmpty>没有匹配的消息。</CommandEmpty>
          <CommandList>
            {(item: SearchItem) => (
              <CommandItem
                key={item.value}
                onClick={() => {
                  onSelect(item.message)
                  onClose()
                }}
                value={item}
              >
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-muted-foreground text-xs">
                    {dateShort(item.message.date)}
                    {' '}
                    {jstTime(item.message.ts)}
                  </span>
                  <span className="truncate">{item.message.text}</span>
                </span>
              </CommandItem>
            )}
          </CommandList>
        </Command>
      </CommandDialogPopup>
    </CommandDialog>
  )
}
