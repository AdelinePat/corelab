import { useState, type FormEvent } from 'react'
import { Button } from '@/components/Button'
import { ErrorState } from '@/components/ErrorState'
import { FormError } from '@/components/FormError'
import { Spinner } from '@/components/Spinner'
import { toFormError } from '@/features/auth/error-message'
import { formatDate } from '@/lib/format'
import { useAllCourses } from '../classes/use-classes'
import { ImportMcqCard, type LessonChoice } from './ImportMcqCard'
import type { McqVersion } from './mcqs-api'
import { mcqLines, thresholdProblem, thresholdText } from './mcq-helpers'
import { useMcq, useMcqs, useUpdateThreshold } from './use-mcqs'

// /admin/mcqs: every MCQ, import a new one or a new version, change a threshold
export function McqsPage() {
  const mcqs = useMcqs()
  const courses = useAllCourses()
  const [currentOnly, setCurrentOnly] = useState(true)
  // "New version" fills the import form with the lesson; the key makes the form start again from it
  const [preset, setPreset] = useState<LessonChoice | null>(null)

  const courseTitle = new Map((courses.data ?? []).map((course) => [course.id, course.title]))

  return (
    <section className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">MCQs</h1>
        <p className="mt-1 text-slate-600">
          One MCQ per lesson. Students must reach the threshold to unlock the next lesson. 1 point per question.
        </p>
      </div>

      <ImportMcqCard key={preset ? `${preset.courseId}-${preset.lessonId}` : 'empty'} preset={preset} />

      <section className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-5 text-sm">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-lg font-semibold">All MCQs</h2>
          <label className="ml-auto flex items-center gap-2">
            <input
              type="checkbox"
              checked={!currentOnly}
              onChange={() => setCurrentOnly(!currentOnly)}
              className="h-4 w-4 accent-primary"
            />
            Show the old versions too
          </label>
        </div>

        {mcqs.isPending ? (
          <Spinner label="Loading the MCQs…" />
        ) : mcqs.isError ? (
          <ErrorState error={mcqs.error} />
        ) : mcqs.data.length === 0 ? (
          <p className="text-slate-600">No MCQ yet: import the first one above.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {mcqLines(mcqs.data, currentOnly).map((version) => (
              <McqRow
                key={version.examId}
                version={version}
                courseTitle={courseTitle.get(version.courseId) ?? `Course ${version.courseId}`}
                onNewVersion={() => {
                  setPreset({ courseId: version.courseId, lessonId: version.lessonId })
                  window.scrollTo({ top: 0, behavior: 'smooth' })
                }}
              />
            ))}
          </ul>
        )}
      </section>
    </section>
  )
}

type McqRowProps = { version: McqVersion; courseTitle: string; onNewVersion: () => void }

function McqRow({ version, courseTitle, onNewVersion }: McqRowProps) {
  const [editing, setEditing] = useState(false)
  const [showQuestions, setShowQuestions] = useState(false)

  return (
    <li className={`rounded-md border ${version.isCurrent ? 'border-slate-200' : 'border-dashed border-slate-300 bg-slate-50'}`}>
      <div className="flex flex-wrap items-center gap-3 p-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium">
            {version.title}{' '}
            <span className="font-normal text-slate-500">
              · v{version.version}
              {version.isCurrent ? '' : ' (old version)'}
            </span>
          </p>
          <p className="text-slate-600">
            {courseTitle} › {version.lessonTitle} · {version.questionCount} questions · threshold{' '}
            <span className="font-medium">{thresholdText(version)}</span> · {formatDate(version.createdAt)}
          </p>
        </div>
        <Button variant="secondary" aria-expanded={showQuestions} onClick={() => setShowQuestions(!showQuestions)}>
          {showQuestions ? 'Hide questions' : 'Questions'}
        </Button>
        <Button variant="secondary" onClick={() => setEditing(!editing)}>
          Threshold
        </Button>
        {version.isCurrent && (
          <Button variant="secondary" onClick={onNewVersion}>
            New version
          </Button>
        )}
      </div>
      {editing && <ThresholdForm version={version} onDone={() => setEditing(false)} />}
      {showQuestions && <McqQuestions examId={version.examId} />}
    </li>
  )
}

function ThresholdForm({ version, onDone }: { version: McqVersion; onDone: () => void }) {
  const update = useUpdateThreshold()
  const [value, setValue] = useState(String(version.passThreshold))
  const problem = thresholdProblem(value, version.maxScore)

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (problem) return
    update.mutate({ examId: version.examId, passThreshold: Number(value) }, { onSuccess: onDone })
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2 border-t border-slate-200 p-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1">
          <span className="font-medium">New threshold (0 to {version.maxScore})</span>
          <input
            type="number"
            min={0}
            max={version.maxScore}
            step={1}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            autoFocus
            className="h-9 w-28 rounded-md border border-slate-400 px-2"
          />
        </label>
        <Button type="submit" disabled={!!problem || update.isPending}>
          {update.isPending ? 'Saving…' : 'Save'}
        </Button>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
      </div>
      <p className="text-slate-600">
        The past attempts keep their result: a new threshold only counts for the next attempts.
      </p>
      {problem && <p className="text-red-700">{problem}</p>}
      {update.isError && <FormError {...toFormError(update.error)} />}
    </form>
  )
}

// the questions of one version, with the correct answers (admin only)
function McqQuestions({ examId }: { examId: number }) {
  const mcq = useMcq(examId)
  if (mcq.isPending) return <p className="border-t border-slate-200 p-3 text-slate-600">Loading the questions…</p>
  if (mcq.isError) {
    return (
      <div className="border-t border-slate-200 p-3">
        <FormError {...toFormError(mcq.error)} />
      </div>
    )
  }
  return (
    <ol className="flex list-decimal flex-col gap-3 border-t border-slate-200 p-3 pl-8">
      {mcq.data.questions.map((question) => (
        <li key={question.questionId}>
          <p className="font-medium">{question.prompt}</p>
          <ul className="mt-1 flex flex-col gap-1">
            {question.choices.map((choice) => (
              <li key={choice.choiceId} className={choice.isCorrect ? 'font-medium text-emerald-800' : 'text-slate-600'}>
                {choice.isCorrect ? '✓ ' : '✗ '}
                {choice.label}
                <span className="sr-only">{choice.isCorrect ? ' (correct)' : ' (wrong)'}</span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  )
}
