import { Link } from 'react-router'
import { ErrorState } from '@/components/ErrorState'
import { ProgressBar } from '@/components/ProgressBar'
import { Spinner } from '@/components/Spinner'
import { formatDate, formatPoints } from '@/lib/format'
import { lessonHasExam } from '@/features/courses/lesson-status'
import { useMyCourseProgress, useMyProgress } from '@/features/courses/use-courses'
import type { CourseProgressSummary, LessonProgress } from '@/types/student'
import { ExamHistoryList } from '@/features/exam-history/ExamHistoryList'
import { useMyExamHistory } from '@/features/exam-history/use-exam-history'

function statusOf(lesson: LessonProgress): { label: string; className: string } {
  if (lesson.passed) return { label: 'Passed', className: 'bg-jade/15 border-jade' }
  if (lesson.attemptCount > 0) return { label: 'Failed — retry', className: 'bg-tangerine/20 border-tangerine' }
  return { label: 'Not attempted', className: 'bg-slate-100 border-slate-300' }
}

// one course: GET /api/me/courses/:courseId/progress (only lessons that have an MCQ)
function CourseGrades({ summary }: { summary: CourseProgressSummary }) {
  const progress = useMyCourseProgress(summary.courseId)
  // this page is about MCQs: the lessons without MCQ are left out
  const mcqLessons = (progress.data?.lessons ?? []).filter(lessonHasExam)
  const passedCount = mcqLessons.filter((lesson) => lesson.passed).length
  const percent = mcqLessons.length === 0 ? 0 : Math.round((passedCount * 100) / mcqLessons.length)

  return (
    <article className="rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center gap-4">
        <h2 className="text-lg font-semibold">
          <Link to={`/courses/${summary.courseId}`} className="hover:underline">
            {summary.title}
          </Link>
        </h2>
        {mcqLessons.length > 0 && (
          <>
            <span className="text-sm text-slate-600">
              {passedCount} of {mcqLessons.length} {mcqLessons.length === 1 ? 'MCQ' : 'MCQs'} passed
            </span>
            <div className="w-full sm:ml-auto sm:w-48">
              <ProgressBar percent={percent} label={`MCQs passed in ${summary.title}`} />
            </div>
          </>
        )}
      </div>

      {progress.isPending ? (
        <p className="mt-4 text-sm text-slate-600">Loading…</p>
      ) : progress.isError ? (
        <div className="mt-4">
          <ErrorState error={progress.error} />
        </div>
      ) : mcqLessons.length === 0 ? (
        <p className="mt-4 text-sm text-slate-600">No MCQ in this course yet.</p>
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b-2 border-slate-800">
              <tr>
                <th className="py-2 pr-4">Lesson</th>
                <th className="py-2 pr-4">Best score</th>
                <th className="py-2 pr-4">Last attempt</th>
                <th className="py-2 pr-4">Attempts</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {[...mcqLessons]
                .sort((a, b) => a.position - b.position)
                .map((lesson) => {
                  const status = statusOf(lesson)
                  return (
                    <tr key={lesson.lessonId} className="border-b border-slate-200">
                      <td className="py-2 pr-4">{lesson.title}</td>
                      <td className="py-2 pr-4 font-medium">{lesson.bestScore === null ? '—' : formatPoints(lesson.bestScore, lesson.maxScore)}</td>
                      <td className="py-2 pr-4">
                        {lesson.latestAttempt
                          ? `${formatDate(lesson.latestAttempt.submittedAt)} · ${formatPoints(lesson.latestAttempt.score, lesson.maxScore)}`
                          : '—'}
                      </td>
                      <td className="py-2 pr-4">{lesson.attemptCount}</td>
                      <td className="py-2">
                        <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${status.className}`}>
                          {status.label}
                        </span>
                      </td>
                    </tr>
                  )
                })}
            </tbody>
          </table>
        </div>
      )}
    </article>
  )
}

// all my MCQ results, course by course: GET /api/me/progress
export function GradesPage() {
  const progress = useMyProgress()

  if (progress.isPending) return <Spinner label="Loading your grades…" />
  if (progress.isError) return <ErrorState error={progress.error} />

  // counted by the server: lessons completed (MCQ passed, or read when there is no MCQ)
  const passed = progress.data.reduce((sum, course) => sum + course.passed, 0)
  const total = progress.data.reduce((sum, course) => sum + course.total, 0)

  return (
    <section className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">My grades</h1>
        <p className="mt-1 text-slate-600">Your MCQ results, course by course. 1 point per question.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-3xl font-semibold">
            {passed} / {total}
          </p>
          <p className="text-sm text-slate-600">Lessons completed, all courses</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <p className="text-3xl font-semibold">{progress.data.length}</p>
          <p className="text-sm text-slate-600">Courses</p>
        </div>
      </div>

      {progress.data.length === 0 ? (
        <p className="rounded-md border border-slate-200 bg-white p-6 text-slate-600">You have no course yet.</p>
      ) : (
        progress.data.map((summary) => <CourseGrades key={summary.courseId} summary={summary} />)
      )}

      <MyAttempts />
    </section>
  )
}

// every attempt, not only the best and the last one: GET /api/me/exam-history
function MyAttempts() {
  const history = useMyExamHistory()

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-5">
      <h2 className="text-lg font-semibold">All my attempts</h2>
      {history.isPending ? (
        <p className="text-sm text-slate-600">Loading…</p>
      ) : history.isError ? (
        <ErrorState error={history.error} />
      ) : (
        <ExamHistoryList history={history.data} />
      )}
    </section>
  )
}
