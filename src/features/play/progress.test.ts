import { describe, expect, it } from 'vitest'
import type { Question } from '../quiz/schema.ts'
import type { SessionState } from '../quiz/session.ts'
import {
  clearProgress,
  forgetQuizProgress,
  resetProgressForTests,
  resumeProgress,
  saveProgress,
  subsetKey,
} from './progress.ts'

const q = (id: string): Question => ({
  id,
  type: 'true_false',
  prompt: `Statement ${id}`,
  answer: true,
  explanation: 'Because.',
})
const all = ['a', 'b', 'c', 'd'].map(q)

function session(answered: string[], index = answered.length): SessionState {
  return {
    index,
    answers: answered.map((id) => ({ questionId: id, value: true, correct: true })),
    streak: answered.length,
    bestStreak: answered.length,
  }
}

describe('saved progress', () => {
  it('resumes in the saved order, after a reload', () => {
    const order = [all[2], all[0], all[3], all[1]]
    saveProgress('quiz', {
      questions: order,
      subset: undefined,
      session: session(['c', 'a']),
      attemptId: 'run1',
    })
    resetProgressForTestsKeepStorage()
    const r = resumeProgress('quiz', all, undefined)
    expect(r?.questions.map((x) => x.id)).toEqual(['c', 'a', 'd', 'b'])
    expect(r?.session.index).toBe(2)
    expect(r?.attemptId).toBe('run1')
  })

  it('stays on an answered last question so its results button shows', () => {
    saveProgress('quiz', {
      questions: all,
      subset: undefined,
      session: session(['a', 'b', 'c', 'd'], 4),
      attemptId: 'run1',
    })
    expect(resumeProgress('quiz', all, undefined)?.session.index).toBe(3)
  })

  it('adds questions written since, and drops ones that are gone', () => {
    saveProgress('quiz', {
      questions: [all[0], all[1]],
      subset: undefined,
      session: session(['a', 'b']),
      attemptId: 'run1',
    })
    const r = resumeProgress('quiz', [all[1], all[2], all[3]], undefined)
    expect(r?.questions.map((x) => x.id)).toEqual(['b', 'c', 'd'])
    expect(r?.session.answers.map((a) => a.questionId)).toEqual(['b'])
    expect(r?.session.index).toBe(1)
  })

  it('keeps "Retry missed" runs apart from the whole quiz', () => {
    const subset = subsetKey(all, [all[3], all[1]])
    expect(subset).toEqual(['b', 'd'])
    expect(subsetKey(all, all)).toBeUndefined()

    saveProgress('quiz', {
      questions: all,
      subset: undefined,
      session: session(['a']),
      attemptId: 'full',
    })
    saveProgress('quiz', {
      questions: [all[1], all[3]],
      subset,
      session: session(['b']),
      attemptId: 'retry',
    })
    expect(resumeProgress('quiz', all, undefined)?.attemptId).toBe('full')
    expect(resumeProgress('quiz', [all[1], all[3]], subset)?.attemptId).toBe('retry')

    clearProgress('quiz', subset)
    expect(resumeProgress('quiz', [all[1], all[3]], subset)).toBeUndefined()
    expect(resumeProgress('quiz', all, undefined)).toBeDefined()

    saveProgress('quiz', {
      questions: [all[1], all[3]],
      subset,
      session: session(['b']),
      attemptId: 'retry',
    })
    forgetQuizProgress('quiz')
    expect(resumeProgress('quiz', all, undefined)).toBeUndefined()
    expect(resumeProgress('quiz', [all[1], all[3]], subset)).toBeUndefined()
  })

  it('ignores damaged storage', () => {
    localStorage.setItem('qg.progress.v1', '{"quiz": {"order": "nope"}}')
    resetProgressForTestsKeepStorage()
    expect(resumeProgress('quiz', all, undefined)).toBeUndefined()
    localStorage.setItem('qg.progress.v1', 'not json')
    resetProgressForTestsKeepStorage()
    expect(resumeProgress('quiz', all, undefined)).toBeUndefined()
    resetProgressForTests()
  })
})

/** Simulates a reload: drops the in-memory copy but keeps what was written to storage. */
function resetProgressForTestsKeepStorage() {
  const saved = localStorage.getItem('qg.progress.v1')
  resetProgressForTests()
  if (saved !== null) localStorage.setItem('qg.progress.v1', saved)
}
