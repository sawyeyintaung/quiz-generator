import hljs from 'highlight.js/lib/core'
import bash from 'highlight.js/lib/languages/bash'
import c from 'highlight.js/lib/languages/c'
import cpp from 'highlight.js/lib/languages/cpp'
import csharp from 'highlight.js/lib/languages/csharp'
import css from 'highlight.js/lib/languages/css'
import go from 'highlight.js/lib/languages/go'
import java from 'highlight.js/lib/languages/java'
import javascript from 'highlight.js/lib/languages/javascript'
import json from 'highlight.js/lib/languages/json'
import kotlin from 'highlight.js/lib/languages/kotlin'
import php from 'highlight.js/lib/languages/php'
import python from 'highlight.js/lib/languages/python'
import ruby from 'highlight.js/lib/languages/ruby'
import rust from 'highlight.js/lib/languages/rust'
import shell from 'highlight.js/lib/languages/shell'
import sql from 'highlight.js/lib/languages/sql'
import swift from 'highlight.js/lib/languages/swift'
import typescript from 'highlight.js/lib/languages/typescript'
import xml from 'highlight.js/lib/languages/xml'
import yaml from 'highlight.js/lib/languages/yaml'

// Only common languages are bundled, to keep the app small. Each registers its usual
// aliases too (js, ts, py, sh, html, cs, rs, yml ...).
const languages = {
  bash,
  c,
  cpp,
  csharp,
  css,
  go,
  java,
  javascript,
  json,
  kotlin,
  php,
  python,
  ruby,
  rust,
  shell,
  sql,
  swift,
  typescript,
  xml,
  yaml,
}
for (const [name, language] of Object.entries(languages)) hljs.registerLanguage(name, language)

export type Segment =
  | { kind: 'text'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'block'; text: string; language?: string }

// A fenced block: ```lang\n...``` or ```...```. An unclosed fence runs to the end.
// The language tag only counts when a line break follows it, so ```x = 1``` is all code.
const FENCE = /```(?:([\w+#.-]+)[^\S\n]*\n|[^\S\n]*\n?)([\s\S]*?)(?:\n?[^\S\n]*```|$)/g
const INLINE = /`([^`\n]+)`/g

function inline(text: string, out: Segment[]) {
  let last = 0
  for (const m of text.matchAll(INLINE)) {
    if (m.index > last) out.push({ kind: 'text', text: text.slice(last, m.index) })
    out.push({ kind: 'code', text: m[1] })
    last = m.index + m[0].length
  }
  if (last < text.length) out.push({ kind: 'text', text: text.slice(last) })
}

/** Splits question text into prose, `inline code` and ```fenced``` code blocks. */
export function parseRichText(text: string): Segment[] {
  const out: Segment[] = []
  let last = 0
  for (const m of text.matchAll(FENCE)) {
    // Blocks sit on their own line, so line breaks next to them would only add space.
    const before = text.slice(last, m.index).replace(/\n+$/, '')
    if (before) inline(last > 0 ? before.replace(/^\n+/, '') : before, out)
    const code = m[2].replace(/^\n+|\s+$/g, '')
    if (code) out.push({ kind: 'block', text: code, language: m[1]?.toLowerCase() })
    last = m.index + m[0].length
  }
  const rest = text.slice(last)
  if (rest) inline(last > 0 ? rest.replace(/^\n+/, '') : rest, out)
  return out
}

/**
 * Syntax-highlighted HTML for a code block, or undefined for a language we do not
 * bundle (or none given): the caller then shows the code as plain text. highlight.js
 * escapes the code, so the HTML is safe to insert.
 */
export function highlightCode(code: string, language?: string): string | undefined {
  if (!language || !hljs.getLanguage(language)) return undefined
  return hljs.highlight(code, { language, ignoreIllegals: true }).value
}
