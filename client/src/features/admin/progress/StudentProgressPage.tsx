import { Link, useParams } from 'react-router'
import { ErrorState } from '@/components/ErrorState'
import { ProgressBar } from '@/components/ProgressBar'
import { Spinner } from '@/components/Spinner'
import { formatDate, formatPoints } from '@/lib/format'
import type { StudentCourseProgress } from './progress-api'
import { totalOf } from './progress-table'
import { useStudentProgress } from './use-progress'
import { ExamHistoryList } from '@/features/exam-history/ExamHistoryList'
import { useStudentExamHistory } from '@/features/exam-history/use-exam-history'
import { countAttempts } from '@/features/exam-history/attempt-result'

type Lesson = StudentCourseProgress['lessons'][number]

function statusOf(lesson: Lesson): { label: string; className: string } {
  // a lesson without MCQ is completed when the student marked it as read
  if (!lesson.hasExam) {
    return lesson.readAt
      ? { label: `Read on ${formatDate(lesson.readAt)}`, className: 'bg-jade/15 border-jade' }
      : { label: 'Not read', className: 'bg-slate-100 border-slate-300' }
  }
  if (lesson.passed) return { label: 'Passed', className: 'bg-jade/15 border-jade' }
  if (lesson.attemptCount > 0) return { label: 'Failed', className: 'bg-tangerine/20 border-tangerine' }
  return { label: 'Not attempted', className: 'bg-slate-100 border-slate-300' }
}

// /admin/students/:userId: one student, lesson by lesson
export function StudentProgressPage() {
  const userId = Number(useParams().userId)
  const progress = useStudentProgress(userId)

  if (progress.isPending) return <Spinner label="Loading the progress…" />
  if (progress.isError) return <ErrorState error={progress.error} notFoundText="This student does not exist." />

  const student = progress.data
  const total = totalOf(student.courses)

  return (
    <section className="flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="text-sm text-slate-600">
        <Link to={student.classId ? `/admin/progress?classId=${student.classId}` : '/admin/progress'} className="underline">
          Progress
        </Link>{' '}
        /{' '}
        <span className="text-slate-900">
          {student.firstname} {student.lastname}
        </span>
      </nav>

      <div>
        <h1 className="text-2xl font-semibold">
          {student.firstname} {student.lastname}
        </h1>
        <p className="mt-1 text-slate-600">
          {student.classId ? (
            <Link to={`/admin/classes/${student.classId}`} className="text-primary underline">
              See the class
            </Link>
          ) : (
            'In no class yet.'
          )}{' '}
          · {total.passed} of {total.total} {total.total === 1 ? 'lesson' : 'lessons'} completed
        </p>
      </div>

      {student.courses.length === 0 ? (
        <p className="rounded-md border border-slate-200 bg-white p-6 text-slate-600">No course for this student.</p>
      ) : (
        student.courses.map((course) => (
          <article key={course.courseId} className="rounded-lg border border-slate-200 bg-white p-5 text-sm">
            <div className="flex flex-wrap items-center gap-4">
              <h2 className="text-lg font-semibold">{course.title}</h2>
              <span className="text-slate-600">
                {course.total === 0 ? 'No lesson in this course' : `${course.passed} of ${course.total} lessons completed`}
              </span>
              {course.total > 0 && (
                <div className="w-full sm:ml-auto sm:w-48">
                  <ProgressBar percent={course.percent} label={`Progress in ${course.title}`} />
                </div>
              )}
            </div>
            {course.lessons.length > 0 && (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full text-left">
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
                    {[...course.lessons]
                      .sort((a, b) => a.position - b.position)
                      .map((lesson) => {
                        const status = statusOf(lesson)
                        return (
                          <tr key={lesson.lessonId} className="border-b border-slate-200">
                            <td className="py-2 pr-4">
                              {lesson.title}
                              {!lesson.hasExam && <span className="ml-2 text-xs text-slate-500">(no MCQ)</span>}
                            </td>
                            <td className="py-2 pr-4 font-medium">
                              {lesson.bestScore === null ? '—' : formatPoints(lesson.bestScore, lesson.maxScore)}
                            </td>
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
        ))
      )}
      <AttemptHistory userId={userId} />
    </section>
  )
}

// every attempt of the student; "See the answers" opens what was ticked
function AttemptHistory({ userId }: { userId: number }) {
  const history = useStudentExamHistory(userId)

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-5 text-sm">
      <h2 className="text-lg font-semibold">
        Attempt history
        {history.data && <span className="font-normal text-slate-500"> ({countAttempts(history.data)})</span>}
      </h2>
      {history.isPending ? (
        <p className="text-slate-600">Loading…</p>
      ) : history.isError ? (
        <ErrorState error={history.error} />
      ) : (
        <ExamHistoryList history={history.data} detailLink={(attemptId) => `/admin/attempts/${attemptId}`} />
      )}
    </section>
  )
}
