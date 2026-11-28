import { Link, useParams } from 'react-router'
import { ErrorState } from '@/components/ErrorState'
import { ProgressBar } from '@/components/ProgressBar'
import { Spinner } from '@/components/Spinner'
import { formatDate, formatPoints } from '@/lib/format'
import { canOpen, computeLessonStatuses, type LessonWithStatus } from './lesson-status'
import { LessonStatusBadge } from './LessonStatusBadge'
import { completionText, computeCompletion } from './progress-text'
import { useMyCourse, useMyCourseProgress } from './use-courses'

function lessonDetail(lesson: LessonWithStatus): string {
  if (lesson.status === 'scheduled' && lesson.availableFrom) return `Opens on ${formatDate(lesson.availableFrom)}`
  if (lesson.status === 'locked') return 'Pass the MCQ of the lesson before to open it'
  if (!lesson.hasExam) {
    return lesson.status === 'read' ? 'No MCQ · marked as read' : 'No MCQ · mark it as read once you are done'
  }
  if (!lesson.progress || lesson.progress.bestScore === null) return 'MCQ not taken yet'
  const { bestScore, bestMaxScore, attemptCount } = lesson.progress
  return `Best MCQ score: ${formatPoints(bestScore, bestMaxScore)} correct answers · ${attemptCount} attempt(s)`
}

const ACTION_LABEL = { passed: 'Review lesson', read: 'Review lesson', failed: 'Retry', available: 'Start lesson' } as const

// one course, lesson by lesson: GET /api/me/courses/:id + .../progress
export function CoursePage() {
  const courseId = Number(useParams().courseId)
  const course = useMyCourse(courseId)
  const progress = useMyCourseProgress(courseId)

  if (course.isPending || progress.isPending) return <Spinner />
  if (course.isError) return <ErrorState error={course.error} notFoundText="This course does not exist or is not open to your class." />
  if (progress.isError) return <ErrorState error={progress.error} />

  const lessons = computeLessonStatuses(course.data.lessons, progress.data.lessons)
  const completion = computeCompletion(lessons) // every lesson counts, with an MCQ or not

  return (
    <section className="flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="text-sm text-slate-600">
        <Link to="/courses" className="underline">
          My courses
        </Link>{' '}
        / <span className="text-slate-900">{course.data.title}</span>
      </nav>

      <div className="flex flex-col gap-6 lg:flex-row">
        <div className="flex flex-1 flex-col gap-3">
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <h1 className="text-2xl font-semibold">{course.data.title}</h1>
            {course.data.description && <p className="mt-1 text-slate-600">{course.data.description}</p>}
            <div className="mt-4">
              <ProgressBar percent={completion.percent} label={`Progress in ${course.data.title}`} />
            </div>
            <p className="mt-2 text-sm text-slate-600">{completionText(completion)}</p>
          </div>

          {lessons.length === 0 && (
            <p className="rounded-md border border-slate-200 bg-white p-6 text-slate-600">This course has no lesson yet.</p>
          )}

          <ol className="flex flex-col gap-3">
            {lessons.map((lesson, index) => (
              <li key={lesson.id} className="flex flex-wrap items-center gap-4 rounded-lg border border-slate-200 bg-white p-4">
                <span
                  aria-hidden="true"
                  className={`flex h-9 w-9 items-center justify-center rounded-full border text-sm font-semibold ${lesson.status === 'passed' ? 'border-primary bg-primary text-white' : 'border-slate-400'}`}
                >
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{lesson.title}</p>
                  <p className="text-sm text-slate-600">{lessonDetail(lesson)}</p>
                </div>
                <LessonStatusBadge status={lesson.status} />
                {canOpen(lesson.status) ? (
                  <Link
                    to={`/courses/${courseId}/lessons/${lesson.id}`}
                    className="w-32 rounded-md bg-primary px-3 py-2 text-center text-sm font-medium text-white hover:bg-primary-dark"
                  >
                    {ACTION_LABEL[lesson.status as keyof typeof ACTION_LABEL]}
                  </Link>
                ) : (
                  <span className="w-32 rounded-md border border-slate-300 px-3 py-2 text-center text-sm text-slate-500">
                    Locked
                  </span>
                )}
              </li>
            ))}
          </ol>
        </div>

        <aside className="flex w-full flex-col gap-4 lg:w-72">
          <div className="rounded-lg border border-slate-200 bg-white p-5 text-sm">
            <h2 className="font-semibold">How it works</h2>
            <ol className="mt-2 list-decimal pl-5 text-slate-700">
              <li>Read the lesson.</li>
              <li>Take the MCQ.</li>
              <li>Reach the threshold to unlock the next lesson.</li>
            </ol>
            <p className="mt-2 text-slate-600">You can retry an MCQ as many times as you want.</p>
            <p className="mt-2 text-slate-600">A lesson without MCQ is completed when you mark it as read.</p>
          </div>
        </aside>
      </div>
    </section>
  )
}
