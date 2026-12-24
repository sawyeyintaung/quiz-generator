import { useMemo } from 'react'
import { highlightCode, parseRichText } from './richText.ts'

/**
 * Shows question text with Markdown-style code: `inline code` and ```fenced``` blocks.
 * Renders only phrasing elements (span, code), so it is valid inside headings,
 * paragraphs and buttons. Code blocks wrap long lines instead of scrolling.
 */
export function RichText({ text }: { text: string }) {
  const segments = useMemo(() => parseRichText(text), [text])
  // Most text has no code: keep it a bare string so it reads as one run of text.
  if (segments.length === 1 && segments[0].kind === 'text' && !text.includes('\n')) return text

  return (
    <>
      {segments.map((segment, i) => {
        if (segment.kind === 'text') {
          return (
            <span key={i} className="whitespace-pre-line">
              {segment.text}
            </span>
          )
        }
        if (segment.kind === 'code') {
          return (
            <code
              key={i}
              className="border-border bg-bg rounded-md border px-1.5 py-0.5 font-mono text-[0.85em] font-medium tracking-normal break-words box-decoration-clone"
            >
              {segment.text}
            </code>
          )
        }
        const html = highlightCode(segment.text, segment.language)
        const blockClass =
          'hljs border-border bg-bg my-3 block rounded-xl border px-4 py-3 text-left font-mono text-sm leading-relaxed font-normal tracking-normal whitespace-pre-wrap break-words'
        return html ? (
          <code
            key={i}
            className={blockClass}
            data-language={segment.language}
            dangerouslySetInnerHTML={{ __html: html }}
          />
        ) : (
          <code key={i} className={blockClass} data-language={segment.language}>
            {segment.text}
          </code>
        )
      })}
    </>
  )
}
