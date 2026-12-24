import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { routes } from '../app/routes.tsx'
import {
  getSettings,
  resetSettingsForTests,
  updateSettings,
} from '../features/settings/settingsStore.ts'
import {
  forgetQuizShuffle,
  resetQuestionOrderForTests,
  setQuizShuffle,
  shouldShuffle,
} from '../features/play/questionOrder.ts'
import { resumeProgress } from '../features/play/progress.ts'
import { demoQuiz } from '../features/quiz/demoQuiz.ts'
import { correctAnswerText } from '../features/quiz/schema.ts'

function renderDemo() {
  const router = createMemoryRouter(routes, { initialEntries: ['/play?demo'] })
  render(<RouterProvider router={router} />)
  return router
}

async function nextQuestion(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: /next question|see results/i }))
}

describe('question order', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    updateSettings({ shuffleQuestions: false })
    forgetQuizShuffle(demoQuiz.id)
  })

  it('a quiz’s own choice overrides the default', async () => {
    updateSettings({ shuffleQuestions: false })
    setQuizShuffle(demoQuiz.id, true)
    expect(shouldShuffle(demoQuiz.id)).toBe(true)
    expect(shouldShuffle('another-quiz')).toBe(false)
    resetQuestionOrderForTests() // still there after a reload
    expect(shouldShuffle(demoQuiz.id)).toBe(true)

    vi.spyOn(Math, 'random').mockReturnValue(0)
    renderDemo()
    expect(
      await screen.findByRole('heading', { name: demoQuiz.questions[1].prompt }),
    ).toBeInTheDocument()
  })

  it('follows the default when a quiz has no choice of its own', async () => {
    const first = render(
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/play?demo'] })} />,
    )
    expect(
      await screen.findByRole('heading', { name: demoQuiz.questions[0].prompt }),
    ).toBeInTheDocument()
    first.unmount()

    updateSettings({ shuffleQuestions: true })
    // With random() = 0, Fisher–Yates moves the second question to the front.
    vi.spyOn(Math, 'random').mockReturnValue(0)
    renderDemo()
    expect(
      await screen.findByRole('heading', { name: demoQuiz.questions[1].prompt }),
    ).toBeInTheDocument()
  })

  it('remembers the default', () => {
    updateSettings({ shuffleQuestions: true })
    resetSettingsForTests()
    expect(getSettings().shuffleQuestions).toBe(true)
  })
})

describe('playing a quiz', () => {
  it('shows feedback and the explanation after answering', async () => {
    const user = userEvent.setup()
    renderDemo()
    await user.click(await screen.findByRole('button', { name: /Mercury/ }))
    expect(await screen.findByText('Correct!')).toBeInTheDocument()
    expect(screen.getByText(demoQuiz.questions[0].explanation)).toBeInTheDocument()
    // Options are locked once answered.
    expect(screen.getByRole('button', { name: /Venus/ })).toBeDisabled()
  })

  it('shows the correct answer after a wrong answer', async () => {
    const user = userEvent.setup()
    renderDemo()
    await user.click(await screen.findByRole('button', { name: /Venus/ }))
    expect(await screen.findByText('Not quite. The answer is: Mercury')).toBeInTheDocument()
  })

  it('supports keyboard answers', async () => {
    const user = userEvent.setup()
    renderDemo()
    await screen.findByRole('heading', { name: demoQuiz.questions[0].prompt })
    await user.keyboard('2')
    expect(await screen.findByText('Correct!')).toBeInTheDocument()
  })

  it('plays through to results and retries missed questions', async () => {
    const user = userEvent.setup()
    const router = renderDemo()

    // Answer the first question wrong and the rest right.
    for (const [i, question] of demoQuiz.questions.entries()) {
      await screen.findByRole('heading', { name: question.prompt })
      const label = i === 0 ? 'Venus' : correctAnswerText(question)
      await user.click(screen.getByRole('button', { name: new RegExp(`^.?\\s*${label}$`) }))
      await nextQuestion(user)
    }

    await waitFor(() => expect(router.state.location.pathname).toBe('/results'))
    expect(await screen.findByRole('heading', { level: 1, name: 'Results' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /You scored 7 out of 8/ })).toBeInTheDocument()
    expect(screen.getByText('Review what you missed')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Retry missed (1)' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/play'))
    expect(
      await screen.findByRole('heading', { name: demoQuiz.questions[0].prompt }),
    ).toBeInTheDocument()
    expect(screen.getByText(/Question 1 of 1 ·/)).toBeInTheDocument()
  })
})

describe('saved progress', () => {
  async function answerFirstTwo(user: ReturnType<typeof userEvent.setup>) {
    for (const question of demoQuiz.questions.slice(0, 2)) {
      await screen.findByRole('heading', { name: question.prompt })
      const label = correctAnswerText(question)
      await user.click(screen.getByRole('button', { name: new RegExp(`^.?\\s*${label}$`) }))
      await nextQuestion(user)
    }
  }

  it('continues where you left off after closing the quiz', async () => {
    const user = userEvent.setup()
    const first = render(
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/play?demo'] })} />,
    )
    await answerFirstTwo(user)
    await screen.findByRole('heading', { name: demoQuiz.questions[2].prompt })
    first.unmount()

    renderDemo()
    expect(
      await screen.findByRole('heading', { name: demoQuiz.questions[2].prompt }),
    ).toBeInTheDocument()
    expect(screen.getByText(/Welcome back: you answered 2 of 8 questions/)).toBeInTheDocument()
    expect(screen.getByText(/Question 3 of 8 ·/)).toBeInTheDocument()
    expect(screen.getByText('2', { selector: 'span.tabular-nums' })).toBeInTheDocument()
  })

  it('starts over after confirming, and forgets the saved run', async () => {
    const user = userEvent.setup()
    const first = render(
      <RouterProvider router={createMemoryRouter(routes, { initialEntries: ['/play?demo'] })} />,
    )
    expect(screen.queryByRole('button', { name: 'Start over' })).not.toBeInTheDocument()
    await answerFirstTwo(user)

    await user.click(screen.getByRole('button', { name: 'Start over' }))
    expect(screen.getByText('Start over? Your 2 answers will be cleared.')).toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Start over' })[1])

    expect(
      await screen.findByRole('heading', { name: demoQuiz.questions[0].prompt }),
    ).toBeInTheDocument()
    expect(screen.getByText(/Question 1 of 8 ·/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Start over' })).not.toBeInTheDocument()
    first.unmount()

    // Nothing to continue after starting over.
    renderDemo()
    expect(
      await screen.findByRole('heading', { name: demoQuiz.questions[0].prompt }),
    ).toBeInTheDocument()
    expect(screen.queryByText(/Welcome back/)).not.toBeInTheDocument()
  })

  it('forgets the run once it reaches results', async () => {
    const user = userEvent.setup()
    const router = renderDemo()
    for (const question of demoQuiz.questions) {
      await screen.findByRole('heading', { name: question.prompt })
      const label = correctAnswerText(question)
      await user.click(screen.getByRole('button', { name: new RegExp(`^.?\\s*${label}$`) }))
      await nextQuestion(user)
    }
    await waitFor(() => expect(router.state.location.pathname).toBe('/results'))
    expect(resumeProgress(demoQuiz.id, demoQuiz.questions, undefined)).toBeUndefined()
  })
})
