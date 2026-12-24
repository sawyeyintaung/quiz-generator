import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useId, useMemo, useRef, useState, type DragEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import {
  DownloadIcon,
  MoreIcon,
  PlayIcon,
  PlusIcon,
  SearchIcon,
  StarIcon,
  UploadIcon,
} from '../components/icons.tsx'
import { quizKindLabel, READY_QUIZ_PROVIDER } from '../features/create/pastedQuiz.ts'
import { CompactQuestionOrderToggle } from '../features/play/QuestionOrderToggle.tsx'
import { useQuizProgress } from '../features/play/progress.ts'
import {
  deleteQuiz,
  exportHistory,
  importHistory,
  isHistoryBackup,
  MAX_TITLE_CHARS,
  renameQuiz,
  saveQuiz,
  useHistory,
  type HistoryEntry,
  type QuizOrigin,
} from '../features/history/db.ts'
import {
  filterLibrary,
  libraryFilters,
  librarySorts,
  missedIds,
  percent,
  summarize,
  type LibraryFilter,
  type LibrarySort,
} from '../features/history/library.ts'
import type { PlayState } from '../features/quiz/navigation.ts'
import type { Quiz } from '../features/quiz/schema.ts'
import { ShareDialog } from '../features/share/ShareDialog.tsx'
import { CoveragePanel } from '../features/coverage/CoveragePanel.tsx'
import {
  downloadJson,
  MAX_SHARED_BYTES,
  parseSharedQuiz,
  quizFileName,
  ShareError,
  toSharedQuiz,
} from '../features/share/shareFormat.ts'
import { useDocumentTitle } from '../lib/useDocumentTitle.ts'

type Status = { kind: 'ok' | 'error'; message: string; quiz?: Quiz } | undefined

const originLabel: Record<QuizOrigin, string | undefined> = {
  generated: undefined,
  pasted: 'Copy & paste',
  imported: 'Imported',
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })

const ghostButton =
  'border-border bg-surface hover:border-brand flex h-11 items-center justify-center gap-2 rounded-xl border-2 text-sm font-bold transition-colors disabled:opacity-40'

export function HistoryPage() {
  useDocumentTitle('My Quizzes')
  const history = useHistory()
  const navigate = useNavigate()
  const fileInput = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<Status>()
  const [dragging, setDragging] = useState(false)
  const [sharing, setSharing] = useState<Quiz>()
  const [filter, setFilter] = useState<LibraryFilter>('all')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<LibrarySort>('recent')
  const sortId = useId()

  const entries = useMemo(() => (Array.isArray(history) ? history : []), [history])
  const shown = useMemo(
    () => filterLibrary(entries, { filter, query, sort }),
    [entries, filter, query, sort],
  )
  const stats = useMemo(() => summarize(entries), [entries])

  function play(state: PlayState) {
    navigate('/play', { state })
  }

  async function importFile(file: File) {
    try {
      if (file.size > MAX_SHARED_BYTES * 20) throw new ShareError('This file is too large.')
      const value: unknown = JSON.parse(await file.text())
      if (isHistoryBackup(value)) {
        const count = await importHistory(value)
        setStatus({
          kind: 'ok',
          message: `Restored ${count} quiz${count === 1 ? '' : 'zes'} from backup.`,
        })
        return
      }
      if (file.size > MAX_SHARED_BYTES) throw new ShareError('This quiz file is too large.')
      const quiz = parseSharedQuiz(value)
      await saveQuiz(quiz, 'imported')
      setStatus({ kind: 'ok', message: `Imported “${quiz.title}”.`, quiz })
    } catch (error) {
      const message =
        error instanceof ShareError
          ? error.message
          : error instanceof SyntaxError
            ? "This file isn't valid JSON."
            : error instanceof Error
              ? error.message
              : 'Could not import this file.'
      setStatus({ kind: 'error', message })
    }
  }

  async function exportAll() {
    const backup = await exportHistory()
    const day = new Date().toISOString().slice(0, 10)
    downloadJson(`my-quizzes-backup-${day}.json`, backup)
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    setDragging(false)
    const file = e.dataTransfer.files[0]
    if (file) void importFile(file)
  }

  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: 'easeOut' }}
      onDragOver={(e) => {
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDragging(false)
      }}
      onDrop={onDrop}
      className="relative"
    >
      <div className="flex flex-wrap items-end justify-between gap-x-5 gap-y-4">
        <div className="min-w-0">
          <p className="text-brand text-xs font-extrabold tracking-widest uppercase">
            Your library
          </p>
          <h1 className="font-display mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
            My Quizzes
          </h1>
          <p className="text-muted mt-2 sm:text-lg">
            Replay, retry what you missed, and share. Saved in this browser.
          </p>
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <button
            type="button"
            onClick={() => fileInput.current?.click()}
            className={`${ghostButton} flex-1 px-4 sm:flex-none`}
          >
            <DownloadIcon size={16} /> Import
          </button>
          <button
            type="button"
            onClick={() => void exportAll()}
            disabled={entries.length === 0}
            className={`${ghostButton} flex-1 px-4 sm:flex-none`}
          >
            <UploadIcon size={16} /> Export all
          </button>
          <Link
            to="/"
            className="bg-accent hover:bg-accent-strong flex h-11 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-white sm:flex-none"
          >
            <PlusIcon size={16} /> New quiz
          </Link>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            aria-label="Import a quiz or backup file"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void importFile(file)
              e.target.value = ''
            }}
          />
        </div>
      </div>

      <AnimatePresence>
        {status && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div
              role={status.kind === 'error' ? 'alert' : 'status'}
              className={`mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm ${
                status.kind === 'error' ? 'bg-wrong/10 text-wrong' : 'bg-correct/10'
              }`}
            >
              <span>{status.message}</span>
              {status.quiz && (
                <button
                  type="button"
                  onClick={() => play({ quiz: status.quiz! })}
                  className="text-brand font-semibold underline"
                >
                  Play now
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {history === undefined ? null : history === 'unavailable' ? (
        <div
          className="border-border text-muted mt-8 rounded-2xl border border-dashed p-8 text-center"
          role="alert"
        >
          <p className="text-text font-semibold">
            My Quizzes isn&apos;t available in this browser window
          </p>
          <p className="mt-1 text-sm">
            Your browser is blocking storage for this site (this often happens in private windows).
            You can still create, play and share quizzes; they just won&apos;t be saved here.
          </p>
        </div>
      ) : history.length === 0 ? (
        <div className="border-border text-muted mt-8 rounded-2xl border border-dashed p-8 text-center">
          <p className="text-text font-semibold">No quizzes yet</p>
          <p className="mt-1 text-sm">
            Quizzes you create, paste or import appear here. You can also drop a{' '}
            <code>.quiz.json</code> file on this page.
          </p>
          <Link
            to="/"
            className="bg-accent hover:bg-accent-strong mt-5 inline-block rounded-xl px-5 py-2.5 font-semibold text-white"
          >
            Create a quiz
          </Link>
        </div>
      ) : (
        <>
          <dl
            aria-label="Summary"
            className="mt-7 grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3"
          >
            <Stat label="Quizzes" value={stats.quizzes} />
            <Stat label="Questions" value={stats.questions} />
            <Stat
              label="Average best"
              value={stats.averageBest === undefined ? '–' : `${stats.averageBest}%`}
            />
            <Stat label="To retry" value={stats.toRetry} highlight={stats.toRetry > 0} />
          </dl>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <label className="relative block min-w-0 flex-[1_1_280px]">
              <span className="sr-only">Search quizzes</span>
              <SearchIcon
                size={18}
                className="text-muted pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by title"
                className="border-border bg-surface focus:border-brand h-11 w-full rounded-xl border-2 pr-3.5 pl-10.5 outline-none"
              />
            </label>
            <div
              role="group"
              aria-label="Filter"
              className="-mx-4 flex w-[calc(100%+2rem)] gap-2 overflow-x-auto px-4 sm:mx-0 sm:w-auto sm:flex-wrap sm:overflow-visible sm:px-0"
            >
              {libraryFilters.map((f) => {
                const active = filter === f.id
                return (
                  <button
                    key={f.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFilter(f.id)}
                    className={`h-11 shrink-0 rounded-full border-2 px-4 text-sm font-bold transition-colors ${
                      active
                        ? 'border-brand bg-brand/10 text-brand'
                        : 'border-border text-muted hover:border-brand/60'
                    }`}
                  >
                    {f.label}
                  </button>
                )
              })}
            </div>
            <div className="flex w-full items-center justify-between gap-2 sm:ml-auto sm:w-auto">
              <p className="text-muted text-sm font-semibold sm:hidden" aria-live="polite">
                {shown.length} quiz{shown.length === 1 ? '' : 'zes'}
              </p>
              <label htmlFor={sortId} className="text-muted hidden text-sm font-semibold sm:block">
                Sort
              </label>
              <select
                id={sortId}
                aria-label="Sort"
                value={sort}
                onChange={(e) => setSort(e.target.value as LibrarySort)}
                className="border-border bg-surface focus:border-brand h-11 rounded-xl border-2 px-3 text-sm font-semibold outline-none"
              >
                {librarySorts.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {shown.length === 0 ? (
            <div className="border-border text-muted mt-5 rounded-2xl border-2 border-dashed px-6 py-12 text-center">
              <p className="text-text text-lg font-bold">No quizzes match</p>
              <p className="mt-1.5 text-sm">Try another search or filter.</p>
            </div>
          ) : (
            <motion.ul layout className="mt-5 grid gap-3.5 md:grid-cols-2 md:gap-4">
              <AnimatePresence initial={false}>
                {shown.map((entry) => (
                  <QuizCard
                    key={entry.quiz.id}
                    entry={entry}
                    onPlay={play}
                    onShare={() => setSharing(entry.quiz)}
                  />
                ))}
              </AnimatePresence>
            </motion.ul>
          )}
        </>
      )}

      <p className="text-muted mt-8 text-xs leading-relaxed">
        Your quizzes are stored only in this browser on this device. Clearing site data removes
        them, and Safari may clear them after 7 days without a visit. Use Export all to keep a
        backup.
      </p>

      <AnimatePresence>
        {dragging && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="border-brand bg-brand/10 pointer-events-none absolute inset-0 grid place-items-center rounded-2xl border-2 border-dashed"
          >
            <p className="text-brand font-semibold">Drop a quiz or backup file to import</p>
          </motion.div>
        )}
      </AnimatePresence>

      <ShareDialog quiz={sharing} onClose={() => setSharing(undefined)} />
    </motion.section>
  )
}

function Stat({
  label,
  value,
  highlight = false,
}: {
  label: string
  value: string | number
  highlight?: boolean
}) {
  return (
    <div className="border-border bg-surface rounded-2xl border px-4 py-3.5 sm:px-5 sm:py-4">
      <dt className="text-muted text-[13px] font-semibold">{label}</dt>
      <dd
        className={`mt-1 text-2xl font-extrabold tabular-nums ${
          highlight ? 'text-amber-600 dark:text-spark' : ''
        }`}
      >
        {value}
      </dd>
    </div>
  )
}

function QuizCard({
  entry,
  onPlay,
  onShare,
}: {
  entry: HistoryEntry
  onPlay: (state: PlayState) => void
  onShare: () => void
}) {
  const { quiz, best, last, attempts } = entry
  const [menuOpen, setMenuOpen] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const [title, setTitle] = useState(quiz.title)
  const menuRef = useRef<HTMLDivElement>(null)
  const menuButton = useRef<HTMLButtonElement>(null)
  const menuId = useId()

  const progress = useQuizProgress(quiz.id)
  const missed = missedIds(entry)
  const label = quiz.provider === READY_QUIZ_PROVIDER ? 'Pasted quiz' : originLabel[quiz.origin]
  const bestPct = best ? percent(best) : 0

  // Close the menu on a click outside it or on Escape (focus goes back to its button).
  useEffect(() => {
    if (!menuOpen) return
    const onPointer = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      setMenuOpen(false)
      menuButton.current?.focus()
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  function choose(action: () => void) {
    setMenuOpen(false)
    action()
  }

  function startRename() {
    setTitle(quiz.title)
    setRenaming(true)
  }

  function saveRename() {
    setRenaming(false)
    if (title.trim() && title.trim() !== quiz.title) void renameQuiz(quiz.id, title)
  }

  const menuItem =
    'hover:bg-bg flex h-11 w-full items-center rounded-[10px] px-3 text-left text-sm font-semibold'

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.97 }}
      className="border-border bg-surface relative flex flex-col gap-4 rounded-[20px] border p-[18px] sm:gap-[18px] sm:p-[22px]"
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {label && (
              <span className="bg-brand/10 text-brand rounded-full px-2.5 py-0.5 text-xs font-bold">
                {label}
              </span>
            )}
            <span className="text-muted text-[13px]">
              {dateFormat.format(new Date(quiz.savedAt))}
            </span>
          </div>
          {renaming ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                saveRename()
              }}
              className="mt-2 flex flex-wrap items-center gap-2"
            >
              <input
                aria-label="Quiz title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') setRenaming(false)
                }}
                maxLength={MAX_TITLE_CHARS}
                autoFocus
                className="border-border bg-bg focus:border-brand h-10 min-w-0 flex-1 rounded-lg border-2 px-2.5 font-bold outline-none"
              />
              <button
                type="submit"
                disabled={!title.trim()}
                className="bg-accent hover:bg-accent-strong h-10 rounded-lg px-3 text-sm font-bold text-white disabled:opacity-50"
              >
                Save
              </button>
              <button
                type="button"
                onClick={() => setRenaming(false)}
                className="text-muted hover:text-text h-10 px-2 text-sm font-semibold"
              >
                Cancel
              </button>
            </form>
          ) : (
            <h2 className="mt-2 text-[17px] leading-snug font-extrabold sm:text-[19px]">
              {quiz.title}
            </h2>
          )}
          <p className="text-muted mt-1 text-[13px] sm:text-sm">
            {quiz.questions.length} question{quiz.questions.length === 1 ? '' : 's'} ·{' '}
            {quizKindLabel(quiz)}
          </p>
          {quiz.settings.focus && (
            <p className="text-muted mt-0.5 truncate text-xs">Focus: {quiz.settings.focus}</p>
          )}
        </div>

        <div ref={menuRef} className="relative shrink-0">
          <button
            ref={menuButton}
            type="button"
            aria-label={`More actions for ${quiz.title}`}
            aria-expanded={menuOpen}
            aria-controls={menuId}
            onClick={() => setMenuOpen((o) => !o)}
            className="border-border text-muted hover:border-brand hover:text-text grid size-11 place-items-center rounded-xl border-2 transition-colors"
          >
            <MoreIcon size={18} />
          </button>
          <AnimatePresence>
            {menuOpen && (
              <motion.div
                id={menuId}
                initial={{ opacity: 0, y: -4, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -4, scale: 0.98 }}
                transition={{ duration: 0.12 }}
                className="border-border bg-surface absolute top-[calc(100%+6px)] right-0 z-20 flex w-52 flex-col rounded-2xl border p-1.5 shadow-xl"
              >
                <button type="button" className={menuItem} onClick={() => choose(startRename)}>
                  Rename
                </button>
                <button type="button" className={menuItem} onClick={() => choose(onShare)}>
                  Share link
                </button>
                <button
                  type="button"
                  className={menuItem}
                  onClick={() => choose(() => downloadJson(quizFileName(quiz), toSharedQuiz(quiz)))}
                >
                  Download quiz file
                </button>
                <div className="bg-border mx-1.5 my-1 h-px" />
                <button
                  type="button"
                  className={`${menuItem} text-wrong`}
                  onClick={() => choose(() => setConfirming(true))}
                >
                  Delete quiz
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {best ? (
        <div>
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-sm">
              <span className="text-2xl font-extrabold tabular-nums">{bestPct}%</span>
              <span className="text-muted font-semibold"> best</span>
            </p>
            <p className="text-muted text-[13px] tabular-nums">
              {attempts.length} attempt{attempts.length === 1 ? '' : 's'}
              {last && ` · last ${last.correct}/${last.total}`}
            </p>
          </div>
          <div
            className="bg-border mt-2.5 h-2 overflow-hidden rounded-full"
            role="img"
            aria-label={`Best score ${best.correct} of ${best.total}`}
          >
            <div className="bg-correct h-full rounded-full" style={{ width: `${bestPct}%` }} />
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2.5 rounded-xl bg-amber-400/10 px-3.5 py-3">
          <StarIcon size={18} className="shrink-0 text-amber-600 dark:text-spark" />
          <p className="text-sm">Not played yet. Your first score will show here.</p>
        </div>
      )}

      <CoveragePanel sourceId={quiz.sourceId} compact />

      <div className="border-border mt-auto flex flex-col gap-2.5 border-t pt-4 lg:flex-row lg:flex-wrap lg:items-center">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => onPlay({ quiz })}
            className="bg-accent hover:bg-accent-strong flex h-11 flex-1 items-center justify-center gap-2 rounded-xl px-[18px] text-sm font-bold text-white lg:flex-none"
          >
            <PlayIcon size={14} />
            {progress
              ? `Continue · ${progress.answers.length}/${quiz.questions.length}`
              : attempts.length
                ? 'Play again'
                : 'Play'}
          </button>
          {missed.length > 0 && (
            <button
              type="button"
              onClick={() => onPlay({ quiz, questionIds: missed })}
              className="border-border hover:border-brand flex h-11 flex-1 items-center justify-center rounded-xl border-2 px-3.5 text-sm font-bold lg:flex-none"
            >
              Retry missed ({missed.length})
            </button>
          )}
        </div>
        <CompactQuestionOrderToggle quizId={quiz.id} className="lg:ml-auto" />
      </div>

      <AnimatePresence>
        {confirming && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="bg-wrong/10 flex flex-wrap items-center gap-2 rounded-xl px-3.5 py-3 text-sm">
              <span className="mr-auto font-semibold">Delete this quiz and its scores?</span>
              <button
                type="button"
                onClick={() => void deleteQuiz(quiz.id)}
                className="bg-wrong h-10 rounded-lg px-3.5 font-bold text-white"
              >
                Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className="text-muted hover:text-text h-10 px-2 font-semibold"
              >
                Cancel
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.li>
  )
}
