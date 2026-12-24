import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { RichText } from './RichText.tsx'
import { highlightCode, parseRichText } from './richText.ts'

describe('parseRichText', () => {
  it('leaves plain text alone', () => {
    expect(parseRichText('What is 2 + 2?')).toEqual([{ kind: 'text', text: 'What is 2 + 2?' }])
  })

  it('finds inline code', () => {
    expect(parseRichText('What does `len(x)` return?')).toEqual([
      { kind: 'text', text: 'What does ' },
      { kind: 'code', text: 'len(x)' },
      { kind: 'text', text: ' return?' },
    ])
  })

  it('finds a fenced block with its language and keeps indentation', () => {
    const text =
      'What does this print?\n```python\nfor i in range(2):\n    print(i)\n```\nPick one.'
    expect(parseRichText(text)).toEqual([
      { kind: 'text', text: 'What does this print?' },
      { kind: 'block', text: 'for i in range(2):\n    print(i)', language: 'python' },
      { kind: 'text', text: 'Pick one.' },
    ])
  })

  it('treats a one-line fence as code, not a language tag', () => {
    expect(parseRichText('```x = 1```')).toEqual([{ kind: 'block', text: 'x = 1' }])
  })

  it('runs an unclosed fence to the end', () => {
    expect(parseRichText('Look:\n```js\nlet a = 1')).toEqual([
      { kind: 'text', text: 'Look:' },
      { kind: 'block', text: 'let a = 1', language: 'js' },
    ])
  })
})

describe('highlightCode', () => {
  it('highlights a known language and escapes HTML', () => {
    const html = highlightCode('const a = "<b>"', 'js')
    expect(html).toContain('hljs-keyword')
    expect(html).toContain('&lt;b&gt;')
  })

  it('returns undefined for unknown or missing languages', () => {
    expect(highlightCode('x', 'brainfudge')).toBeUndefined()
    expect(highlightCode('x')).toBeUndefined()
  })
})

describe('RichText', () => {
  it('renders code as code elements, never as raw HTML from the text', () => {
    const { container } = render(
      <h2>
        <RichText text={'Run `<img src=x>`:\n```\n<script>alert(1)</script>\n```'} />
      </h2>,
    )
    const codes = container.querySelectorAll('code')
    expect(codes).toHaveLength(2)
    expect(codes[0].textContent).toBe('<img src=x>')
    expect(codes[1].textContent).toBe('<script>alert(1)</script>')
    expect(container.querySelector('img, script')).toBeNull()
  })

  it('adds highlighting for a known language', () => {
    const { container } = render(<RichText text={'```python\ndef f():\n    return 1\n```'} />)
    expect(container.querySelector('code .hljs-keyword')?.textContent).toBe('def')
  })
})
