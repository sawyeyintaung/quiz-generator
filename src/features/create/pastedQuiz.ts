import { parsePastedReply } from '../generate/pasteImport.ts'
import type { GenerationRequest } from '../generate/types.ts'
import type { Quiz } from '../quiz/schema.ts'
import { MAX_SHARED_QUESTIONS } from '../share/shareFormat.ts'
import { newId } from '../../lib/id.ts'

/** Ready-made quiz JSON can be large: 100 questions with explanations fit well under this. */
export const MAX_PASTED_QUIZ_CHARS = 200_000

/** Marks quizzes from the Paste quiz tab: their difficulty was never chosen. */
export const READY_QUIZ_PROVIDER = 'pasted-quiz'

/**
 * The short description shown next to a quiz's question count: its difficulty, or for a
 * ready-made quiz (no chosen difficulty) its question types.
 */
export function quizKindLabel(quiz: Pick<Quiz, 'provider' | 'questions' | 'settings'>): string {
  if (quiz.provider !== READY_QUIZ_PROVIDER) {
    const d = quiz.settings.difficulty
    return d[0].toUpperCase() + d.slice(1)
  }
  const types = new Set(quiz.questions.map((q) => q.type))
  return types.size > 1
    ? 'Mixed types'
    : types.has('true_false')
      ? 'True / false'
      : 'Multiple choice'
}

export type PastedQuizResult = { quiz: Quiz; note?: string } | { error: string }

// Pasted questions are accepted whatever their type, count or difficulty.
const anyQuiz: GenerationRequest = {
  source: { kind: 'text', text: '' },
  count: MAX_SHARED_QUESTIONS,
  difficulty: 'medium',
  types: ['multiple_choice', 'true_false'],
}

/**
 * Turns ready-made quiz JSON (for example one written in Claude, ChatGPT or Gemini)
 * into a quiz to play. Accepts the same shapes as the copy-and-paste flow.
 */
export function quizFromPastedText(
  text: string,
  random: () => number = Math.random,
): PastedQuizResult {
  const result = parsePastedReply(text, anyQuiz, random, { fuzzyDedupe: false })
  if (result.questions.length === 0) {
    return {
      error:
        "We couldn't find any quiz questions. Paste the whole JSON, starting with { and ending with }.",
    }
  }
  const { invalid, duplicates, extra } = result.skipped
  const skipped = [
    duplicates && `${duplicates} duplicate${duplicates === 1 ? '' : 's'}`,
    invalid && `${invalid} unreadable question${invalid === 1 ? '' : 's'}`,
    extra &&
      `${extra} question${extra === 1 ? '' : 's'} over the ${MAX_SHARED_QUESTIONS}-question limit`,
  ].filter(Boolean)

  const types = [...new Set(result.questions.map((q) => q.type))]
  const quiz: Quiz = {
    id: newId(),
    title: result.title ?? 'My quiz',
    source: { kind: 'text', label: 'Pasted quiz' },
    settings: { count: result.questions.length, difficulty: 'medium', types },
    provider: READY_QUIZ_PROVIDER,
    questions: result.questions,
    createdAt: new Date().toISOString(),
  }
  return { quiz, note: skipped.length ? `Skipped ${skipped.join(', ')}.` : undefined }
}
