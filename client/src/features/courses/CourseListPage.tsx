import { ErrorState } from '@/components/ErrorState'
import { Spinner } from '@/components/Spinner'
import { useAuth } from '@/features/auth/use-auth'
import { CourseCard } from './CourseCard'
import { useMyCourses, useMyProgress } from './use-courses'

// student home: GET /api/me/courses + GET /api/me/progress
export function CourseListPage() {
  const { user } = useAuth()
  const courses = useMyCourses()
  const progress = useMyProgress()

  return (
    <section className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Welcome back, {user?.firstname}</h1>
        <p className="mt-1 text-slate-600">Here is where you are in your courses.</p>
      </div>

      {courses.isPending ? (
        <Spinner label="Loading your courses…" />
      ) : courses.isError ? (
        <ErrorState error={courses.error} />
      ) : courses.data.length === 0 ? (
        <p className="rounded-md border border-slate-200 bg-white p-6 text-slate-600">
          You have no course yet. Your administrator assigns courses to your class.
        </p>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {courses.data.map((course) => (
            <CourseCard
              key={course.id}
              courseId={course.id}
              title={course.title}
              summary={progress.data?.find((line) => line.courseId === course.id)}
            />
          ))}
        </div>
      )}
    </section>
  )
}
