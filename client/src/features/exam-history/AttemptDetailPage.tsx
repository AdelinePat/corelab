import { Link, useParams } from 'react-router'
import { ErrorState } from '@/components/ErrorState'
import { Spinner } from '@/components/Spinner'
import { formatDateTime, formatPoints } from '@/lib/format'
import { questionOutcome, questionPoints, type QuestionOutcome } from './attempt-result'
import { useExamAttemptDetail } from './use-exam-history'

const OUTCOME: Record<QuestionOutcome, { label: string; className: string }> = {
  right: { label: 'Right', className: 'border-jade bg-jade/15' },
  partial: { label: 'Partly right', className: 'border-sky bg-sky/20' },
  wrong: { label: 'Wrong', className: 'border-tangerine bg-tangerine/20' },
}

// /admin/attempts/:attemptId : what the student ticked, question by question
export function AttemptDetailPage() {
  const attemptId = Number(useParams().attemptId)
  const detail = useExamAttemptDetail(attemptId)

  if (detail.isPending) return <Spinner label="Loading the attempt…" />
  if (detail.isError) return <ErrorState error={detail.error} notFoundText="This attempt does not exist." />

  const { attempt, course, lesson, exam, answersRecorded, questions } = detail.data

  return (
    <section className="flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="text-sm text-slate-600">
        <Link to={`/admin/students/${attempt.userId}`} className="underline">
          Student
        </Link>{' '}
        / <span className="text-slate-900">Attempt</span>
      </nav>

      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">{exam.title}</h1>
        <p className="text-slate-600">
          {course.title} › {lesson.title} · version {exam.version} · {formatDateTime(attempt.submittedAt)}
        </p>
        <p className="text-lg">
          <span className="font-semibold">{formatPoints(attempt.score, attempt.maxScore)}</span>{' '}
          <span className="text-slate-600">(threshold {exam.passThreshold})</span>{' '}
          <span
            className={`ml-2 rounded-full border px-2.5 py-0.5 text-sm font-medium ${
              attempt.passed ? 'border-jade bg-jade/15' : 'border-tangerine bg-tangerine/20'
            }`}
          >
            {attempt.passed ? 'Passed' : 'Failed'}
          </span>
        </p>
      </div>

      {!answersRecorded && (
        <p role="status" className="rounded-md border border-slate-300 bg-slate-50 p-3 text-sm text-slate-700">
          No ticked answer was saved for this attempt: it was made before the answers were recorded, or the student
          ticked nothing. Only the score is known.
        </p>
      )}

      <ol className="flex flex-col gap-3">
        {questions.map((question, index) => {
          const outcome = OUTCOME[questionOutcome(question.choices)]
          return (
            <li key={question.questionId} className="rounded-lg border border-slate-200 bg-white p-4 text-sm">
              <div className="flex flex-wrap items-start gap-2">
                <p className="flex-1 font-medium">
                  {index + 1}. {question.prompt}
                </p>
                {answersRecorded && (
                  <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${outcome.className}`}>
                    {outcome.label} · {formatPoints(Math.round(questionPoints(question.choices) * 100) / 100, 1)}
                  </span>
                )}
              </div>
              <ul className="mt-2 flex flex-col gap-1">
                {question.choices.map((choice) => (
                  <li key={choice.choiceId} className="flex items-center gap-2">
                    {/* ticked or not: a box, and words for screen readers */}
                    <span aria-hidden="true" className="w-5 text-center">
                      {choice.selected ? '☑' : '☐'}
                    </span>
                    <span className={choice.isCorrect ? 'font-medium text-emerald-800' : 'text-slate-700'}>
                      {choice.label}
                    </span>
                    <span className="text-xs text-slate-500">
                      {choice.isCorrect ? '(right answer)' : ''}
                      {choice.selected ? ' — ticked by the student' : ''}
                    </span>
                  </li>
                ))}
              </ul>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
