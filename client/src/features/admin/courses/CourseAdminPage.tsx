import { Link, useParams } from 'react-router'
import { ErrorState } from '@/components/ErrorState'
import { Spinner } from '@/components/Spinner'
import { ImportLessonCard } from './ImportLessonCard'
import { LessonsCard } from './LessonsCard'
import { useCourse, useCourseLessons } from './use-admin-courses'

// /admin/courses/:courseId: the lessons of a course, import and edit them
export function CourseAdminPage() {
  const courseId = Number(useParams().courseId)
  const course = useCourse(courseId)
  const lessons = useCourseLessons(courseId)

  if (course.isPending) return <Spinner label="Loading the course…" />
  if (course.isError) return <ErrorState error={course.error} notFoundText="This course does not exist." />

  return (
    <section className="flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="text-sm text-slate-600">
        <Link to="/admin/courses" className="underline">
          Courses
        </Link>{' '}
        / <span className="text-slate-900">{course.data.title}</span>
      </nav>
      <div>
        <h1 className="text-2xl font-semibold">{course.data.title}</h1>
        {course.data.description && <p className="mt-1 text-slate-600">{course.data.description}</p>}
      </div>
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <LessonsCard courseId={courseId} lessons={lessons} />
        <ImportLessonCard courseId={courseId} existing={lessons.data ?? []} />
      </div>
    </section>
  )
}
