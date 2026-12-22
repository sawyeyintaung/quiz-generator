import { describe, expect, it } from 'vitest'
import { READY_QUIZ_PROVIDER } from '../create/pastedQuiz.ts'
import { demoQuiz } from '../quiz/demoQuiz.ts'
import type { Attempt, HistoryEntry, QuizOrigin } from './db.ts'
import { filterLibrary, summarize } from './library.ts'

function entry(
  id: string,
  title: string,
  origin: QuizOrigin,
  score?: [number, number],
  extra: { provider?: string; missed?: number } = {},
): HistoryEntry {
  const attempt: Attempt | undefined = score && {
    id: `a-${id}`,
    quizId: id,
    questionIds: [],
    answers: Array.from({ length: extra.missed ?? 0 }, (_, i) => ({
      questionId: `q${i}`,
      value: 0,
      correct: false,
    })),
    correct: score[0],
    total: score[1],
    bestStreak: 0,
    finishedAt: '2026-12-01T00:00:00Z',
  }
  return {
    quiz: { ...demoQuiz, id, title, origin, provider: extra.provider, savedAt: '2026-12-01' },
    attempts: attempt ? [attempt] : [],
    best: attempt,
    last: attempt,
  }
}

const list = [
  entry('1', 'Volcanoes', 'generated', [6, 10], { missed: 4 }),
  entry('2', 'React interview', 'pasted', undefined, { provider: READY_QUIZ_PROVIDER }),
  entry('3', 'Algebra', 'imported', [9, 10], { missed: 1 }),
  entry('4', 'Biology', 'pasted', [10, 10]), // AI-written by copy and paste
]
const titles = (entries: HistoryEntry[]) => entries.map((e) => e.quiz.title)
const view = (filter: Parameters<typeof filterLibrary>[1]['filter'], sort = 'recent' as const) =>
  titles(filterLibrary([...list], { filter, query: '', sort }))

describe('filterLibrary', () => {
  it('filters by where a quiz came from and whether it was played', () => {
    expect(view('created')).toEqual(['Volcanoes', 'Biology'])
    expect(view('pasted')).toEqual(['React interview'])
    expect(view('imported')).toEqual(['Algebra'])
    expect(view('unplayed')).toEqual(['React interview'])
  })

  it('searches titles and sorts', () => {
    expect(titles(filterLibrary(list, { filter: 'all', query: 'ALG', sort: 'recent' }))).toEqual([
      'Algebra',
    ])
    expect(titles(filterLibrary([...list], { filter: 'all', query: '', sort: 'title' }))).toEqual([
      'Algebra',
      'Biology',
      'React interview',
      'Volcanoes',
    ])
    // Weakest first, unplayed before any score.
    expect(titles(filterLibrary([...list], { filter: 'all', query: '', sort: 'score' }))).toEqual([
      'React interview',
      'Volcanoes',
      'Algebra',
      'Biology',
    ])
  })
})

describe('summarize', () => {
  it('counts quizzes, questions, the average best and questions to retry', () => {
    const s = summarize(list)
    expect(s.quizzes).toBe(4)
    expect(s.questions).toBe(4 * demoQuiz.questions.length)
    expect(s.averageBest).toBe(Math.round((60 + 90 + 100) / 3))
    expect(s.toRetry).toBe(5)
    expect(summarize([]).averageBest).toBeUndefined()
  })
})
