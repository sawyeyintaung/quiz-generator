import { useSyncExternalStore } from 'react'
import type { Question } from '../quiz/schema.ts'
import type { RecordedAnswer, SessionState } from '../quiz/session.ts'

/**
 * Unfinished quiz runs, kept in this browser so a quiz can be closed and picked up
 * later. One run per quiz; it is removed when the run reaches its results.
 */
const KEY = 'qg.progress.v1'
/** The oldest unfinished runs are dropped past this. */
const MAX_ENTRIES = 50

export type SavedProgress = {
  /** Question ids of this run, in the order they are played. */
  order: string[]
  answers: RecordedAnswer[]
  index: number
  streak: number
  bestStreak: number
  attemptId: string
  updatedAt: string
}

type Store = Record<string, SavedProgress>

const isStringArray = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === 'string')

function isAnswer(v: unknown): v is RecordedAnswer {
  if (typeof v !== 'object' || v === null) return false
  const a = v as Record<string, unknown>
  return (
    typeof a.questionId === 'string' &&
    (typeof a.value === 'number' || typeof a.value === 'boolean') &&
    typeof a.correct === 'boolean'
  )
}

function isProgress(v: unknown): v is SavedProgress {
  if (typeof v !== 'object' || v === null) return false
  const p = v as Record<string, unknown>
  return (
    isStringArray(p.order) &&
    Array.isArray(p.answers) &&
    p.answers.every(isAnswer) &&
    [p.index, p.streak, p.bestStreak].every((n) => Number.isInteger(n) && (n as number) >= 0) &&
    typeof p.attemptId === 'string' &&
    typeof p.updatedAt === 'string'
  )
}

function read(): Store {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}
    return Object.fromEntries(Object.entries(value).filter(([, p]) => isProgress(p)))
  } catch {
    return {}
  }
}

let store: Store | undefined
const listeners = new Set<() => void>()

function current(): Store {
  store ??= read()
  return store
}

function write(next: Store) {
  // Keep the most recently played runs.
  const entries = Object.entries(next).sort(([, a], [, b]) =>
    a.updatedAt.localeCompare(b.updatedAt),
  )
  store = Object.fromEntries(entries.slice(-MAX_ENTRIES))
  try {
    localStorage.setItem(KEY, JSON.stringify(store))
  } catch {
    // Storage unavailable or full: progress lasts for this page view only.
  }
  listeners.forEach((l) => l())
}

/** Sorted ids for a subset run, or undefined for a run of the whole quiz. */
export function subsetKey(all: Question[], run: Question[]): string[] | undefined {
  return run.length === all.length ? undefined : run.map((q) => q.id).sort()
}

/** Each run has its own entry: the whole quiz, or one "Retry missed" subset of it. */
const keyFor = (quizId: string, subset?: string[]) =>
  subset ? `${quizId}|${subset.join(',')}` : quizId

export type ResumedRun = {
  questions: Question[]
  session: SessionState
  attemptId: string
}

/**
 * The saved run for these questions, made to fit them: questions that no longer exist
 * are dropped and new ones (a quiz still being written) go at the end.
 */
export function resumeProgress(
  quizId: string,
  questions: Question[],
  subset: string[] | undefined,
): ResumedRun | undefined {
  const saved = current()[keyFor(quizId, subset)]
  if (!saved) return undefined
  const byId = new Map(questions.map((q) => [q.id, q]))
  const kept = saved.order.filter((id) => byId.has(id))
  const ordered = [...kept, ...questions.filter((q) => !kept.includes(q.id)).map((q) => q.id)]
  const playOrder = ordered.map((id) => byId.get(id)!)
  // Keep the answers to the first questions in play order, up to the first unanswered one,
  // so no question is skipped.
  const answers: RecordedAnswer[] = []
  for (const q of playOrder) {
    const answer = saved.answers.find((a) => a.questionId === q.id)
    if (!answer) break
    answers.push(answer)
  }
  if (answers.length === 0) return undefined
  // On the last answered question (not moved on yet) or the next one; never past the end,
  // so a finished run shows its "See results" button.
  const index = Math.min(
    Math.max(saved.index, answers.length - 1),
    answers.length,
    playOrder.length - 1,
  )
  return {
    questions: playOrder,
    session: {
      index,
      answers,
      streak: saved.streak,
      bestStreak: Math.max(saved.bestStreak, saved.streak),
    },
    attemptId: saved.attemptId,
  }
}

export function saveProgress(
  quizId: string,
  run: {
    questions: Question[]
    subset: string[] | undefined
    session: SessionState
    attemptId: string
  },
) {
  const { questions, subset, session, attemptId } = run
  write({
    ...current(),
    [keyFor(quizId, subset)]: {
      order: questions.map((q) => q.id),
      answers: session.answers,
      index: session.index,
      streak: session.streak,
      bestStreak: session.bestStreak,
      attemptId,
      updatedAt: new Date().toISOString(),
    },
  })
}

export function clearProgress(quizId: string, subset?: string[]) {
  const key = keyFor(quizId, subset)
  if (!(key in current())) return
  const { [key]: _old, ...rest } = current()
  write(rest)
}

/** Forgets every unfinished run of a quiz (when it is deleted). */
export function forgetQuizProgress(quizId: string) {
  const all = current()
  const keep = Object.entries(all).filter(([k]) => k !== quizId && !k.startsWith(`${quizId}|`))
  if (keep.length !== Object.keys(all).length) write(Object.fromEntries(keep))
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The unfinished run of the whole quiz, if any (not "Retry missed" runs). */
export function useQuizProgress(quizId: string): SavedProgress | undefined {
  return useSyncExternalStore(
    subscribe,
    () => current()[quizId],
    () => current()[quizId],
  )
}

/** For tests: forget every saved run. */
export function resetProgressForTests() {
  store = undefined
  try {
    localStorage.removeItem(KEY)
  } catch {
    // ignore
  }
}
