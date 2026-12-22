import { useSyncExternalStore } from 'react'
import { getSettings, useSettings } from '../settings/settingsStore.ts'

/**
 * Per-quiz "shuffle questions" choice, kept in this browser. A quiz with no choice
 * follows the default in Settings.
 */
const KEY = 'qg.questionOrder.v1'
/** Plenty for any history; the oldest choices are dropped past this. */
const MAX_ENTRIES = 1000

type Choices = Record<string, boolean>

function read(): Choices {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}
    return Object.fromEntries(
      Object.entries(value).filter((e): e is [string, boolean] => typeof e[1] === 'boolean'),
    )
  } catch {
    return {}
  }
}

let choices: Choices | undefined
const listeners = new Set<() => void>()

function current(): Choices {
  choices ??= read()
  return choices
}

function save(next: Choices) {
  const entries = Object.entries(next)
  choices = Object.fromEntries(entries.slice(-MAX_ENTRIES))
  try {
    localStorage.setItem(KEY, JSON.stringify(choices))
  } catch {
    // Storage unavailable: the choice lasts for this page view.
  }
  listeners.forEach((l) => l())
}

/** Whether this quiz plays shuffled: its own choice, else the default in Settings. */
export function shouldShuffle(quizId: string): boolean {
  return current()[quizId] ?? getSettings().shuffleQuestions
}

export function setQuizShuffle(quizId: string, shuffle: boolean) {
  const { [quizId]: _old, ...rest } = current()
  save({ ...rest, [quizId]: shuffle })
}

export function forgetQuizShuffle(quizId: string) {
  if (!(quizId in current())) return
  const { [quizId]: _old, ...rest } = current()
  save(rest)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useQuizShuffle(quizId: string): boolean {
  const fallback = useSettings().shuffleQuestions
  const own = useSyncExternalStore(
    subscribe,
    () => current()[quizId],
    () => current()[quizId],
  )
  return own ?? fallback
}

/** For tests: reload from storage on next read. */
export function resetQuestionOrderForTests() {
  choices = undefined
}
