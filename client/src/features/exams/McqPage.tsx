import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Button } from '@/components/Button'
import { ErrorState } from '@/components/ErrorState'
import { FormError } from '@/components/FormError'
import { Spinner } from '@/components/Spinner'
import { formatPoints } from '@/lib/format'
import { toFormError } from '@/features/auth/error-message'
import type { StudentExam } from '@/types/student'
import { answerRecap, buildSubmission, countAnswered, toggleChoice, type Answers } from './mcq-answers'
import { shuffleChoices } from './mcq-shuffle'
import { useMyLessonExam, useSubmitExam } from './use-exam'

// take the MCQ of a lesson: loads it, then shows the form
export function McqPage() {
  const params = useParams()
  const courseId = Number(params.courseId)
  const lessonId = Number(params.lessonId)
  const exam = useMyLessonExam(lessonId)

  if (exam.isPending) return <Spinner label="Loading the MCQ…" />
  if (exam.isError) {
    return <ErrorState error={exam.error} notFoundText="This lesson has no MCQ, or it is not open to you yet." />
  }
  // key: another MCQ version = a new form (new order, no ticks kept)
  return <McqForm key={exam.data.examId} exam={exam.data} courseId={courseId} lessonId={lessonId} />
}

type McqFormProps = { exam: StudentExam; courseId: number; lessonId: number }

// one question at a time
function McqForm({ exam, courseId, lessonId }: McqFormProps) {
  const navigate = useNavigate()
  const submit = useSubmitExam()

  // The choices are mixed ONCE, when the form appears (the function given to
  // useState runs only the first time). If the MCQ is loaded again in the
  // background (a notification reloads the student data), the order does not
  // move under the student's eyes. A new attempt = a new order.
  const [data] = useState(() => shuffleChoices(exam))

  // the page's memory: which choices are ticked, which question is shown,
  // and whether the "unanswered questions" warning is open
  const [answers, setAnswers] = useState<Answers>({})
  const [current, setCurrent] = useState(0)
  const [confirming, setConfirming] = useState(false)

  const { questions } = data
  if (questions.length === 0) return <p className="text-slate-600">This MCQ has no question yet.</p>
  const question = questions[current]
  const answered = countAnswered(data, answers)
  const unanswered = questions.length - answered
  const ticked = answers[question.questionId] ?? []
  const isLast = current === questions.length - 1

  function send() {
    submit.mutate(
      { examId: data.examId, answers: buildSubmission(data, answers) },
      {
        // the result travels to the result page with the navigation (no extra request)
        onSuccess: (result) =>
          navigate(`/courses/${courseId}/lessons/${lessonId}/mcq/result`, {
            replace: true,
            state: { result, examTitle: data.title },
          }),
      },
    )
  }

  function onSubmitClick() {
    if (unanswered > 0 && !confirming) setConfirming(true)
    else send()
  }

  return (
    <section className="flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="text-sm text-slate-600">
        <Link to={`/courses/${courseId}/lessons/${lessonId}`} className="underline">
          Back to the lesson
        </Link>
      </nav>

      <div className="flex flex-col gap-6 lg:flex-row">
        <div className="flex min-w-0 flex-1 flex-col gap-5 rounded-lg border border-slate-200 bg-white p-6 sm:p-8">
          <div className="flex flex-wrap items-baseline gap-3">
            <h1 className="text-2xl font-semibold">{data.title}</h1>
            <p className="ml-auto text-sm text-slate-600">Pass with {formatPoints(data.passThreshold, data.maxScore)} points</p>
          </div>

          {/* one button per question: shows where you are and what is answered */}
          <nav aria-label="Questions" className="flex flex-wrap gap-2">
            {questions.map((q, index) => {
              const done = (answers[q.questionId] ?? []).length > 0
              return (
                <button
                  key={q.questionId}
                  type="button"
                  onClick={() => setCurrent(index)}
                  aria-current={index === current ? 'step' : undefined}
                  aria-label={`Question ${index + 1}${done ? ', answered' : ''}`}
                  className={`h-9 w-9 rounded-md border text-sm font-medium ${done ? 'border-primary bg-primary text-white' : 'border-slate-400 bg-white'} ${index === current ? 'outline-2 outline-offset-2 outline-tangerine' : ''}`}
                >
                  {index + 1}
                </button>
              )
            })}
          </nav>

          <p className="text-sm text-slate-600">
            Question {current + 1} of {questions.length} · {answered} answered
          </p>

          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1 text-lg font-semibold">{question.prompt}</legend>
            <p className="mb-2 text-sm text-slate-600">Several answers can be correct. Tick every correct one.</p>
            {question.choices.map((choice) => {
              const checked = ticked.includes(choice.choiceId)
              return (
                <label
                  key={choice.choiceId}
                  className={`flex cursor-pointer items-center gap-3 rounded-md border p-3 ${checked ? 'border-primary bg-sky/20' : 'border-slate-300 bg-white hover:bg-slate-50'}`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => setAnswers(toggleChoice(answers, question.questionId, choice.choiceId))}
                    className="h-5 w-5 accent-primary"
                  />
                  {choice.label}
                </label>
              )
            })}
          </fieldset>

          {/* last question: a recap of every answer before sending. One click goes back to a question */}
          {isLast && (
            <section aria-labelledby="recap-title" className="flex flex-col gap-2 rounded-md border border-slate-200 bg-slate-50 p-4 text-sm">
              <h2 id="recap-title" className="font-semibold">
                Before you submit · {answered} of {questions.length} answered
              </h2>
              <ol className="flex flex-col gap-1">
                {answerRecap(data, answers).map((line) => (
                  <li key={line.index}>
                    <button
                      type="button"
                      onClick={() => setCurrent(line.index)}
                      className="flex w-full items-center gap-3 rounded-md px-2 py-1 text-left hover:bg-white"
                    >
                      <span className="w-8 text-slate-500">{line.index + 1}.</span>
                      <span className="min-w-0 flex-1 truncate">{line.prompt}</span>
                      {line.answered ? (
                        <span className="font-medium text-emerald-800">
                          ✓ Answered ({line.tickedCount} ticked)
                        </span>
                      ) : (
                        <span className="font-medium text-orange-800">✗ Not answered</span>
                      )}
                    </button>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {/* "Submit" only on the last question: before that, the student goes on with "Next" */}
          <div className="mt-2 flex flex-wrap gap-3">
            <Button variant="secondary" disabled={current === 0} onClick={() => setCurrent(current - 1)}>
              ← Previous
            </Button>
            {isLast ? (
              <Button className="ml-auto" disabled={submit.isPending} onClick={onSubmitClick}>
                {submit.isPending ? 'Sending…' : 'Submit my answers'}
              </Button>
            ) : (
              <Button className="ml-auto" onClick={() => setCurrent(current + 1)}>
                Next →
              </Button>
            )}
          </div>
        </div>

        <aside className="flex w-full flex-col gap-4 lg:w-80">
          {submit.isError && <FormError {...toFormError(submit.error)} />}
          {confirming && unanswered > 0 && (
            <div role="alert" className="flex flex-col gap-3 rounded-lg border border-tangerine bg-tangerine/10 p-4 text-sm">
              <p className="font-semibold">
                {unanswered} question{unanswered > 1 ? 's have' : ' has'} no answer.
              </p>
              <p>An unanswered question counts as 0.</p>
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => setConfirming(false)}>
                  Keep going
                </Button>
                <Button onClick={send} disabled={submit.isPending}>
                  Submit anyway
                </Button>
              </div>
            </div>
          )}
          <div className="rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-700">
            <p className="font-semibold">How it is scored</p>
            <p className="mt-1">
              Each question is worth 1 point. A correct ticked answer gives part of the point, but a wrong ticked answer
              gives 0 for the whole question: tick only what you are sure of. The answers are shown in a random order.
            </p>
          </div>
        </aside>
      </div>
    </section>
  )
}
