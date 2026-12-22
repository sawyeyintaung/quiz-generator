import { READY_QUIZ_PROVIDER } from '../create/pastedQuiz.ts'
import type { HistoryEntry } from './db.ts'

export type LibraryFilter = 'all' | 'created' | 'pasted' | 'imported' | 'unplayed'
export type LibrarySort = 'recent' | 'title' | 'score'

export const libraryFilters: { id: LibraryFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'created', label: 'Created' },
  { id: 'pasted', label: 'Pasted' },
  { id: 'imported', label: 'Imported' },
  { id: 'unplayed', label: 'Not played' },
]

export const librarySorts: { id: LibrarySort; label: string }[] = [
  { id: 'recent', label: 'Recently added' },
  { id: 'title', label: 'Title A–Z' },
  { id: 'score', label: 'Lowest best score' },
]

export const percent = (a: { correct: number; total: number }) =>
  a.total ? Math.round((a.correct / a.total) * 100) : 0

/** Ids of the questions missed in the latest run (what "Retry missed" replays). */
export const missedIds = (entry: HistoryEntry) =>
  entry.last?.answers.filter((a) => !a.correct).map((a) => a.questionId) ?? []

function matches(entry: HistoryEntry, filter: LibraryFilter): boolean {
  const ready = entry.quiz.provider === READY_QUIZ_PROVIDER
  switch (filter) {
    case 'all':
      return true
    case 'created': // written by AI, with an API key or by copy and paste
      return !ready && entry.quiz.origin !== 'imported'
    case 'pasted':
      return ready
    case 'imported':
      return entry.quiz.origin === 'imported'
    case 'unplayed':
      return entry.attempts.length === 0
  }
}

export function filterLibrary(
  entries: HistoryEntry[],
  { filter, query, sort }: { filter: LibraryFilter; query: string; sort: LibrarySort },
): HistoryEntry[] {
  const q = query.trim().toLowerCase()
  const list = entries.filter(
    (e) => matches(e, filter) && (!q || e.quiz.title.toLowerCase().includes(q)),
  )
  if (sort === 'title') return list.sort((a, b) => a.quiz.title.localeCompare(b.quiz.title))
  if (sort === 'score') {
    // Weakest first; quizzes never played come before any score.
    const score = (e: HistoryEntry) => (e.best ? percent(e.best) : -1)
    return list.sort((a, b) => score(a) - score(b))
  }
  return list // already newest first
}

export function summarize(entries: HistoryEntry[]) {
  const played = entries.filter((e) => e.best)
  return {
    quizzes: entries.length,
    questions: entries.reduce((n, e) => n + e.quiz.questions.length, 0),
    averageBest: played.length
      ? Math.round(played.reduce((n, e) => n + percent(e.best!), 0) / played.length)
      : undefined,
    toRetry: entries.reduce((n, e) => n + missedIds(e).length, 0),
  }
}
