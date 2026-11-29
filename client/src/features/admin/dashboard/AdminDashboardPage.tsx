import { useQueries } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ErrorState } from '@/components/ErrorState'
import { ProgressBar } from '@/components/ProgressBar'
import { Spinner } from '@/components/Spinner'
import { formatDate } from '@/lib/format'
import { useAllCourses, useClasses } from '../classes/use-classes'
import { useMcqs } from '../mcqs/use-mcqs'
import { getClassProgress } from '../progress/progress-api'
import { percentTone } from '../progress/progress-table'
import { useUsers } from '../users/use-users'
import { BEHIND_PERCENT, classSummary, countCurrentMcqs, latestMcqs } from './dashboard-stats'

// /admin: the overview. Everything comes from routes that already exist
// (users, classes, courses, MCQs, progress of each class): no stats route needed.
export function AdminDashboardPage() {
  const students = useUsers('student')
  const classes = useClasses()
  const courses = useAllCourses()
  const mcqs = useMcqs()

  const courseTitle = new Map((courses.data ?? []).map((course) => [course.id, course.title]))

  return (
    <section className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <p className="mt-1 text-slate-600">An overview of the platform. Click a number to open the page.</p>
      </div>

      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatTile label="Students" value={students.data?.length} isError={students.isError} to="/admin/users" />
        <StatTile label="Classes" value={classes.data?.length} isError={classes.isError} to="/admin/classes" />
        <StatTile label="Courses" value={courses.data?.length} isError={courses.isError} to="/admin/courses" />
        <StatTile
          label="MCQs in use"
          value={mcqs.data ? countCurrentMcqs(mcqs.data) : undefined}
          isError={mcqs.isError}
          to="/admin/mcqs"
        />
      </ul>

      <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
        <section className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-5 text-sm">
          <h2 className="text-lg font-semibold">Progress by class</h2>
          <p className="text-slate-600">
            Lessons completed by the students of each class. Behind = under {BEHIND_PERCENT} %.
          </p>
          {classes.isPending ? (
            <Spinner label="Loading the classes…" />
          ) : classes.isError ? (
            <ErrorState error={classes.error} />
          ) : classes.data.length === 0 ? (
            <p className="text-slate-600">
              No class yet.{' '}
              <Link to="/admin/classes" className="text-primary underline">
                Create the first one
              </Link>
              .
            </p>
          ) : (
            <ClassProgressList classes={classes.data} />
          )}
        </section>

        <section className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-5 text-sm">
          <h2 className="text-lg font-semibold">Latest MCQs</h2>
          {mcqs.isPending ? (
            <Spinner label="Loading the MCQs…" />
          ) : mcqs.isError ? (
            <ErrorState error={mcqs.error} />
          ) : mcqs.data.length === 0 ? (
            <p className="text-slate-600">No MCQ yet: open a lesson from the Courses page to add one.</p>
          ) : (
            <ul className="divide-y divide-slate-200">
              {latestMcqs(mcqs.data, 5).map((mcq) => (
                <li key={mcq.examId} className="py-2">
                  <Link
                    to={`/admin/courses/${mcq.courseId}/lessons/${mcq.lessonId}`}
                    className="font-medium text-primary underline-offset-2 hover:underline"
                  >
                    {mcq.title}
                  </Link>{' '}
                  <span className="text-slate-500">· v{mcq.version}</span>
                  <p className="text-slate-600">
                    {courseTitle.get(mcq.courseId) ?? `Course ${mcq.courseId}`} › {mcq.lessonTitle} ·{' '}
                    {formatDate(mcq.createdAt)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </section>
  )
}

type StatTileProps = { label: string; value: number | undefined; isError: boolean; to: string }

function StatTile({ label, value, isError, to }: StatTileProps) {
  return (
    <li>
      <Link
        to={to}
        className="flex flex-col gap-1 rounded-lg border border-slate-200 bg-white p-5 hover:border-primary focus-visible:outline-2 focus-visible:outline-primary"
      >
        <span className="text-sm text-slate-600">{label}</span>
        <span className="text-3xl font-semibold">{isError ? '—' : value === undefined ? '…' : value}</span>
      </Link>
    </li>
  )
}

// one request per class (GET /api/classes/:classId/progress), in parallel.
// Same query key as the Progress page: what is loaded here is reused there.
function ClassProgressList({ classes }: { classes: { id: number; name: string }[] }) {
  const results = useQueries({
    queries: classes.map((classRoom) => ({
      queryKey: ['admin', 'classes', classRoom.id, 'progress'],
      queryFn: () => getClassProgress(classRoom.id),
    })),
  })

  return (
    <ul className="divide-y divide-slate-200 rounded-md border border-slate-200">
      {classes.map((classRoom, index) => {
        const result = results[index]
        const summary = result.data ? classSummary(result.data) : null
        return (
          <li key={classRoom.id}>
            <Link
              to={`/admin/progress?classId=${classRoom.id}`}
              className="flex flex-wrap items-center gap-3 p-3 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-primary"
            >
              <span className="min-w-40 flex-1">
                <span className="block font-medium">{classRoom.name}</span>
                <span className="block text-slate-600">
                  {summary
                    ? `${summary.studentCount} ${summary.studentCount === 1 ? 'student' : 'students'}` +
                      (summary.behindCount > 0 ? ` · ${summary.behindCount} behind` : '')
                    : result.isError
                      ? 'Could not load the progress'
                      : 'Loading…'}
                </span>
              </span>
              {summary && (
                <>
                  <span className="w-32">
                    <ProgressBar percent={summary.percent} label={`Progress of ${classRoom.name}`} />
                  </span>
                  <span className={`w-14 rounded-md px-2 py-1 text-center font-medium ${percentTone(summary.percent)}`}>
                    {summary.percent === null ? '—' : `${summary.percent} %`}
                  </span>
                </>
              )}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}
