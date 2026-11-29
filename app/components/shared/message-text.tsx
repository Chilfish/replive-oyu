import { Fragment } from 'react'

const URL_PATTERN = /(https?:\/\/[^\s<>"']+)/

/**
 * 纯文本渲染，仅把 http/https 识别为链接，不使用 innerHTML。
 * split 的捕获组保证奇数位是链接，key 用片段内容而非下标。
 */
export function MessageText({ text }: { text: string }) {
  const parts = text.split(new RegExp(URL_PATTERN.source, 'g'))
  return (
    <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
      {parts.map((part, index) =>
        index % 2 === 1
          ? (
              <a
                className="text-primary underline underline-offset-2"
                href={part}
                key={part}
                rel="noopener noreferrer"
                target="_blank"
              >
                {part}
              </a>
            )
          : <Fragment key={`${index}-${part.slice(0, 8)}`}>{part}</Fragment>,
      )}
    </p>
  )
}
