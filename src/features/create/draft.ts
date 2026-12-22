import type { Difficulty } from '../generate/types.ts'
import type { QuestionType } from '../quiz/schema.ts'
import type { ParsedFile } from '../sources/types.ts'

/** 'quiz' is not a source to generate from: it takes a ready-made quiz to play as is. */
export type SourceTab = 'topic' | 'text' | 'file' | 'url' | 'quiz'

export type Draft = {
  tab: SourceTab
  topic: string
  text: string
  focus: string
  /** Titles of the focus suggestions currently picked. */
  focusPicks: string[]
  file?: ParsedFile
  /** PDF page range, 1-based inclusive; undefined = all pages. */
  pageRange?: [number, number]
  url: string
  /** Ready-made quiz JSON pasted on the 'quiz' tab. */
  quizJson: string
  count: number
  difficulty: Difficulty
  types: QuestionType[]
}

export const MIN_TEXT_WORDS = 30

const initialDraft: Draft = {
  tab: 'topic',
  topic: '',
  text: '',
  focus: '',
  focusPicks: [],
  url: '',
  quizJson: '',
  count: 10,
  difficulty: 'medium',
  types: ['multiple_choice', 'true_false'],
}

// Keeps the Create form filled in while moving between pages (this tab only, in memory).
let draft = initialDraft

export function getDraft(): Draft {
  return draft
}

export function saveDraft(next: Draft): Draft {
  draft = next
  return draft
}

export function resetDraftForTests() {
  draft = initialDraft
}
