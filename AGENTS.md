# Agent instructions

Read this file before starting any task in this repo.

## Git

- Do not add `Co-Authored-By` lines, or any other AI attribution, to commit messages or PR descriptions.
- Commit or push only when asked.

## Project

- React 19 + Vite + TypeScript + Tailwind v4. Tests use Vitest with Testing Library.
- Before calling work done, run `npm run lint`, `npm run typecheck` and `npm test`, and for UI or dependency changes `npm run build`.
- The production Content Security Policy (`security.config.ts`) forbids `eval`, inline scripts and inline styles. Any library added must work under it.
- Question text (prompt, options, explanation) may contain Markdown-style code (`inline` and fenced blocks). Render it with `RichText` (`src/features/quiz/RichText.tsx`), never as raw strings.
- When AI prompts in `src/features/generate/prompts.ts` change meaningfully, bump `PROMPT_VERSION`.

## Known issues

- `npm run format:check` reports most files on Windows, because `core.autocrlf=true` checks files out with CRLF. This is not caused by your change.
- `src/pages/Coverage.test.tsx` ("API mode: shows what is left…") is flaky when the full suite runs. It usually passes when run alone.
