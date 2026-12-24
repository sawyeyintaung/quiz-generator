import { render, screen, within, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { beforeEach, describe, expect, it } from 'vitest'
import { routes } from '../app/routes.tsx'
import { READY_QUIZ_PROVIDER } from '../features/create/pastedQuiz.ts'
import { db, deleteQuiz, saveQuiz } from '../features/history/db.ts'
import { resumeProgress, saveProgress } from '../features/play/progress.ts'
import { forgetQuizShuffle, shouldShuffle } from '../features/play/questionOrder.ts'
import { demoQuiz } from '../features/quiz/demoQuiz.ts'
import { correctAnswerText, type Quiz } from '../features/quiz/schema.ts'
import { encodeQuizForLink, toSharedQuiz } from '../features/share/shareFormat.ts'

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<RouterProvider router={router} />)
  return router
}

const quiz: Quiz = {
  ...demoQuiz,
  title: 'Planets 101',
  source: { kind: 'topic', label: 'Planets' },
  questions: demoQuiz.questions.slice(0, 2),
}

beforeEach(async () => {
  await db.quizzes.clear()
  await db.attempts.clear()
})

describe('history and sharing', () => {
  it('imports a quiz file, shows it in My Quizzes, and deletes it after confirming', async () => {
    const user = userEvent.setup()
    renderAt('/my-quizzes')
    expect(await screen.findByText('No quizzes yet')).toBeInTheDocument()

    const file = new File([JSON.stringify(toSharedQuiz(quiz))], 'planets.quiz.json', {
      type: 'application/json',
    })
    await user.upload(await screen.findByLabelText('Import a quiz or backup file'), file)
    expect(await screen.findByText('Imported “Planets 101”.')).toBeInTheDocument()
    const card = (await screen.findByRole('heading', { name: /^Planets 101/ })).closest('li')!
    expect(within(card).getByText('Imported')).toBeInTheDocument()
    expect(within(card).getByText(/^Not played yet/)).toBeInTheDocument()

    // Delete lives in the card's "More actions" menu, and asks first.
    await user.click(within(card).getByRole('button', { name: /More actions/ }))
    await user.click(within(card).getByRole('button', { name: 'Delete quiz' }))
    await user.click(within(card).getByRole('button', { name: 'Delete' }))
    expect(await screen.findByText('No quizzes yet')).toBeInTheDocument()
  })

  it('searches, filters and summarizes quizzes', async () => {
    await saveQuiz({ ...quiz, id: 'planets' }, 'generated')
    await saveQuiz(
      { ...quiz, id: 'ready-2', title: 'React interview', provider: READY_QUIZ_PROVIDER },
      'pasted',
    )
    const user = userEvent.setup()
    renderAt('/my-quizzes')
    await screen.findByRole('heading', { name: /^React interview/ })
    const summary = screen.getByLabelText('Summary')
    expect(within(summary).getByText('Quizzes').nextSibling).toHaveTextContent('2')
    expect(within(summary).getByText('Questions').nextSibling).toHaveTextContent('4')

    await user.click(screen.getByRole('button', { name: 'Pasted' }))
    // Cards animate out, so wait for the filtered one to leave.
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: /^Planets 101/ })).not.toBeInTheDocument(),
    )
    expect(screen.getByRole('heading', { name: /^React interview/ })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'All' }))
    await user.type(screen.getByLabelText('Search quizzes'), 'planet')
    expect(await screen.findByRole('heading', { name: /^Planets 101/ })).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: /^React interview/ })).not.toBeInTheDocument(),
    )

    await user.type(screen.getByLabelText('Search quizzes'), 'zzz')
    expect(await screen.findByText('No quizzes match')).toBeInTheDocument()
  })

  it('shows a ready-made quiz as mixed types and renames it', async () => {
    await saveQuiz({ ...quiz, id: 'ready-1', provider: READY_QUIZ_PROVIDER }, 'pasted')
    const user = userEvent.setup()
    renderAt('/my-quizzes')
    const card = (await screen.findByRole('heading', { name: /^Planets 101/ })).closest('li')!
    const types = new Set(quiz.questions.map((q) => q.type))
    expect(card).toHaveTextContent(types.size > 1 ? 'Mixed types' : /Multiple choice|True \/ false/)
    expect(card).not.toHaveTextContent('Medium')
    expect(within(card).getByText('Pasted quiz')).toBeInTheDocument()

    await user.click(within(card).getByRole('button', { name: /More actions/ }))
    await user.click(within(card).getByRole('button', { name: 'Rename' }))
    const input = within(card).getByLabelText('Quiz title')
    await user.clear(input)
    await user.type(input, 'React interview prep{Enter}')
    expect(
      await screen.findByRole('heading', { name: /^React interview prep/ }),
    ).toBeInTheDocument()
    expect((await db.quizzes.get('ready-1'))?.title).toBe('React interview prep')

    // Question order is chosen per quiz, on its card.
    const renamed = screen.getByRole('heading', { name: /^React interview prep/ }).closest('li')!
    expect(within(renamed).getByRole('button', { name: 'In order' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await user.click(within(renamed).getByRole('button', { name: 'Shuffled' }))
    expect(within(renamed).getByRole('button', { name: 'Shuffled' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(shouldShuffle('ready-1')).toBe(true)
    expect(shouldShuffle('some-other-quiz')).toBe(false)
    forgetQuizShuffle('ready-1')
  })

  it('rejects a file that is not a quiz', async () => {
    const user = userEvent.setup()
    renderAt('/my-quizzes')
    const file = new File(['{"hello": "world"}'], 'other.json', { type: 'application/json' })
    await user.upload(await screen.findByLabelText('Import a quiz or backup file'), file)
    expect(await screen.findByRole('alert')).toHaveTextContent(
      "doesn't look like a Quiz Generator quiz",
    )
  })

  it('plays a shared link, saves the score to My Quizzes, and offers sharing', async () => {
    const user = userEvent.setup()
    const router = renderAt(`/play?q=${encodeQuizForLink(quiz)}`)
    expect(await screen.findByText(/Shared quiz/)).toBeInTheDocument()

    for (const [i, question] of quiz.questions.entries()) {
      await screen.findByRole('heading', { name: question.prompt })
      const label = i === 0 ? 'Venus' : correctAnswerText(question)
      await user.click(screen.getByRole('button', { name: new RegExp(`^.?\\s*${label}$`) }))
      await user.click(await screen.findByRole('button', { name: /next question|see results/i }))
    }
    await waitFor(() => expect(router.state.location.pathname).toBe('/results'))
    expect(await screen.findByText(/Saved to/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Share' }))
    const dialog = await screen.findByRole('dialog', { name: /Share “Planets 101”/ })
    expect((within(dialog).getByLabelText('Share link') as HTMLInputElement).value).toContain(
      '#/play?q=',
    )
    await user.keyboard('{Escape}')

    await user.click(within(screen.getByText(/Saved to/)).getByRole('link', { name: 'My Quizzes' }))
    const card = (await screen.findByRole('heading', { name: /^Planets 101/ })).closest('li')!
    expect(within(card).getByRole('img', { name: 'Best score 1 of 2' })).toBeInTheDocument()
    expect(within(card).getByText('50%')).toBeInTheDocument()
    expect(within(card).getByRole('button', { name: 'Retry missed (1)' })).toBeInTheDocument()
  })

  it('explains a broken share link', async () => {
    renderAt('/play?q=broken')
    expect(await screen.findByRole('alert')).toHaveTextContent(/incomplete or damaged/)
  })
})

describe('unfinished quizzes', () => {
  it('offers to continue, resumes the run, and forgets it when the quiz is deleted', async () => {
    const saved = { ...quiz, id: 'planets' }
    await saveQuiz(saved, 'generated')
    saveProgress(saved.id, {
      questions: saved.questions,
      subset: undefined,
      session: {
        index: 1,
        answers: [{ questionId: saved.questions[0].id, value: 1, correct: true }],
        streak: 1,
        bestStreak: 1,
      },
      attemptId: 'run1',
    })
    const user = userEvent.setup()
    renderAt('/my-quizzes')
    const card = (await screen.findByRole('heading', { name: /^Planets 101/ })).closest('li')!
    await user.click(within(card).getByRole('button', { name: 'Continue · 1/2' }))
    expect(
      await screen.findByRole('heading', { name: saved.questions[1].prompt }),
    ).toBeInTheDocument()
    expect(screen.getByText(/Question 2 of 2 ·/)).toBeInTheDocument()

    await deleteQuiz(saved.id)
    expect(resumeProgress(saved.id, saved.questions, undefined)).toBeUndefined()
  })
})
