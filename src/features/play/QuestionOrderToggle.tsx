import { ShuffleIcon } from '../../components/icons.tsx'
import { SegmentedControl } from '../create/SegmentedControl.tsx'
import { updateSettings, useSettings } from '../settings/settingsStore.ts'
import { setQuizShuffle, useQuizShuffle } from './questionOrder.ts'

const options = [
  { value: 'in-order', label: 'In order' },
  { value: 'shuffled', label: 'Shuffled' },
] as const

type Props = { className?: string }

/** "In order / Shuffled" for one quiz. */
export function QuestionOrderToggle({ quizId, className = 'w-56' }: Props & { quizId: string }) {
  const shuffle = useQuizShuffle(quizId)
  return (
    <div className={className}>
      <SegmentedControl
        label="Question order"
        options={[...options]}
        value={shuffle ? 'shuffled' : 'in-order'}
        onChange={(v) => setQuizShuffle(quizId, v === 'shuffled')}
      />
    </div>
  )
}

/** A small two-button "In order / Shuffled" switch for one quiz, for tight spaces like cards. */
export function CompactQuestionOrderToggle({ quizId, className = '' }: Props & { quizId: string }) {
  const shuffle = useQuizShuffle(quizId)
  const seg = (on: boolean) =>
    `flex h-9 flex-1 items-center justify-center gap-1.5 rounded-[9px] px-3 text-[13px] font-bold transition-colors ${
      on ? 'bg-surface text-text shadow-sm dark:bg-border' : 'text-muted hover:text-text'
    }`
  return (
    <div
      role="group"
      aria-label="Question order"
      className={`bg-bg border-border flex rounded-xl border p-[3px] ${className}`}
    >
      <button
        type="button"
        aria-pressed={!shuffle}
        onClick={() => setQuizShuffle(quizId, false)}
        className={seg(!shuffle)}
      >
        In order
      </button>
      <button
        type="button"
        aria-pressed={shuffle}
        onClick={() => setQuizShuffle(quizId, true)}
        className={seg(shuffle)}
      >
        <ShuffleIcon size={14} />
        Shuffled
      </button>
    </div>
  )
}

/** The default for quizzes with no choice of their own. */
export function DefaultQuestionOrderToggle({ className = 'w-60' }: Props) {
  const { shuffleQuestions } = useSettings()
  return (
    <div className={className}>
      <SegmentedControl
        label="Default question order"
        options={[...options]}
        value={shuffleQuestions ? 'shuffled' : 'in-order'}
        onChange={(v) => updateSettings({ shuffleQuestions: v === 'shuffled' })}
      />
    </div>
  )
}
