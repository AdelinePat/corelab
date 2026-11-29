import { Link, useSearchParams } from 'react-router'
import { ErrorState } from '@/components/ErrorState'
import { Spinner } from '@/components/Spinner'
import { useClasses } from '../classes/use-classes'
import { courseColumns, percentTone, sortStudents, totalOf } from './progress-table'
import { useClassProgress } from './use-progress'

function Percent({ percent, passed, total }: { percent: number | null; passed: number; total: number }) {
  return (
    <span className={`inline-block min-w-24 rounded-md px-2 py-1 text-center ${percentTone(percent)}`}>
      {percent === null ? 'no MCQ' : `${percent} %`}
      {total > 0 && <span className="block text-xs">{passed} / {total}</span>}
    </span>
  )
}

// /admin/progress?classId=1: one line per student, one column per course
export function ClassProgressPage() {
  const classes = useClasses()
  // the chosen class lives in the URL: the page can be reloaded or shared
  const [searchParams, setSearchParams] = useSearchParams()
  const classId = Number(searchParams.get('classId')) || null
  const progress = useClassProgress(classId)

  return (
    <section className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Progress</h1>
        <p className="mt-1 text-slate-600">
          Lessons completed by each student, course by course (MCQ passed, or lesson read when it has no MCQ). Click a
          student to see the details lesson by lesson.
        </p>
      </div>

      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Class</span>
        <select
          value={classId ?? ''}
          onChange={(event) => setSearchParams(event.target.value ? { classId: event.target.value } : {})}
          className="h-10 w-72 rounded-md border border-slate-400 bg-white px-2"
        >
          <option value="">Choose a class</option>
          {(classes.data ?? []).map((classRoom) => (
            <option key={classRoom.id} value={classRoom.id}>
              {classRoom.name}
            </option>
          ))}
        </select>
      </label>

      {classId === null ? null : progress.isPending ? (
        <Spinner label="Loading the progress…" />
      ) : progress.isError ? (
        <ErrorState error={progress.error} notFoundText="This class does not exist." />
      ) : progress.data.students.length === 0 ? (
        <p className="rounded-md border border-slate-200 bg-white p-6 text-slate-600">
          No student in this class.{' '}
          <Link to={`/admin/classes/${classId}`} className="text-primary underline">
            Add students
          </Link>
        </p>
      ) : (
        <ProgressTable students={progress.data.students} />
      )}
    </section>
  )
}

function ProgressTable({ students }: { students: Parameters<typeof courseColumns>[0] }) {
  const columns = courseColumns(students)
  return (
    <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white p-4">
      <table className="w-full text-left text-sm">
        <thead className="border-b-2 border-slate-800">
          <tr>
            <th className="py-2 pr-4">Student</th>
            <th className="py-2 pr-4">All courses</th>
            {columns.map((column) => (
              <th key={column.courseId} className="py-2 pr-4">
                {column.title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sortStudents(students).map((student) => {
            const total = totalOf(student.courses)
            const byCourse = new Map(student.courses.map((course) => [course.courseId, course]))
            return (
              <tr key={student.userId} className="border-b border-slate-200">
                <td className="py-2 pr-4">
                  <Link to={`/admin/students/${student.userId}`} className="font-medium text-primary underline">
                    {student.lastname} {student.firstname}
                  </Link>
                </td>
                <td className="py-2 pr-4">
                  <Percent {...total} />
                </td>
                {columns.map((column) => {
                  const course = byCourse.get(column.courseId)
                  return (
                    <td key={column.courseId} className="py-2 pr-4">
                      {course ? <Percent {...course} /> : <span className="text-slate-400">—</span>}
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
