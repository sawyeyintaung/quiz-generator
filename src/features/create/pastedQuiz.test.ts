import { describe, expect, it } from 'vitest'
import { mc, tf } from '../../test/fakeClient.ts'
import { quizFromPastedText } from './pastedQuiz.ts'

const q1 = mc(1, 'What is magma called at the surface?', 'Lava', ['Ash', 'Basalt', 'Pumice'])
const q2 = tf(2, 'Most active volcanoes lie on the Pacific Ring of Fire.', true)

describe('quizFromPastedText', () => {
  it('builds a playable quiz from ready-made JSON with the title it gives', () => {
    const r = quizFromPastedText(
      `{"title": "Volcanoes", "totalIdeas": 81, "questions": [${q1},${q2}]}`,
    )
    if ('error' in r) throw new Error(r.error)
    expect(r.quiz.title).toBe('Volcanoes')
    expect(r.quiz.questions).toHaveLength(2)
    expect(r.quiz.settings.count).toBe(2)
    expect(r.quiz.settings.types).toEqual(['multiple_choice', 'true_false'])
    expect(r.note).toBeUndefined()
  })

  it('keeps more than 20 questions', () => {
    const word = (n: number) =>
      n.toString(26).replace(/./g, (c) => 'abcdefghijklmnopqrstuvwxyz'[parseInt(c, 26)])
    const many = Array.from({ length: 81 }, (_, i) =>
      tf(
        i + 1,
        `${word(i * 7919 + 1000)} ${word(i * 104729 + 50000)} ${word(i * 31 + 700)}?`,
        true,
      ),
    )
    const r = quizFromPastedText(`{"questions": [${many.join(',')}]}`)
    if ('error' in r) throw new Error(r.error)
    expect(r.quiz.questions).toHaveLength(81)
    expect(r.quiz.title).toBe('My quiz')
  })

  it('keeps similar questions but drops exact repeats', () => {
    const a = tf(1, 'Index keys are safe if the list never reorders.', true)
    const b = tf(2, 'Index keys are safe if the list often reorders.', false)
    const r = quizFromPastedText(`[${a},${b},${a}]`)
    if ('error' in r) throw new Error(r.error)
    expect(r.quiz.questions).toHaveLength(2)
    expect(r.note).toBe('Skipped 1 duplicate.')
  })

  it('notes skipped questions and rejects text with none', () => {
    const bad = '{"type": "multiple_choice", "prompt": "x", "options": ["a"]}'
    const r = quizFromPastedText(`[${q1},${bad}]`)
    if ('error' in r) throw new Error(r.error)
    expect(r.note).toBe('Skipped 1 unreadable question.')
    expect(quizFromPastedText('hello')).toHaveProperty('error')
  })
})
