import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/Button'
import { ErrorState } from '@/components/ErrorState'
import { FormError } from '@/components/FormError'
import { Spinner } from '@/components/Spinner'
import { toFormError } from '@/features/auth/error-message'
import { useAllCourses } from '../classes/use-classes'
import { useCreateCourse } from './use-admin-courses'

// /admin/courses: every course, and a form to create one
export function CoursesPage() {
  const courses = useAllCourses()
  const createCourse = useCreateCourse()
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!title.trim()) return
    createCourse.mutate(
      { title, description },
      {
        onSuccess: () => {
          setTitle('')
          setDescription('')
        },
      },
    )
  }

  return (
    <section className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Courses</h1>
        <p className="mt-1 text-slate-600">
          A course is a list of lessons. Assign it to a class (page Classes) so its students can see it.
        </p>
      </div>

      <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-5 text-sm">
        <h2 className="text-lg font-semibold">New course</h2>
        <label className="flex flex-col gap-1">
          <span className="font-medium">Title</span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={1000}
            placeholder="e.g. Docker"
            className="h-10 max-w-md rounded-md border border-slate-400 px-3"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">
            Description <span className="font-normal text-slate-500">(optional)</span>
          </span>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={1000}
            rows={2}
            className="max-w-md rounded-md border border-slate-400 px-3 py-2"
          />
        </label>
        <Button type="submit" disabled={!title.trim() || createCourse.isPending} className="self-start">
          {createCourse.isPending ? 'Creating…' : 'Create course'}
        </Button>
        {createCourse.isError && <FormError {...toFormError(createCourse.error)} />}
      </form>

      {courses.isPending ? (
        <Spinner label="Loading the courses…" />
      ) : courses.isError ? (
        <ErrorState error={courses.error} />
      ) : courses.data.length === 0 ? (
        <p className="rounded-md border border-slate-200 bg-white p-6 text-slate-600">No course yet: create the first one.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {courses.data.map((course) => (
            <li key={course.id}>
              <Link
                to={`/admin/courses/${course.id}`}
                className="flex h-full flex-col gap-1 rounded-lg border border-slate-200 bg-white p-4 hover:border-primary"
              >
                <span className="font-medium">{course.title}</span>
                {course.description && <span className="text-sm text-slate-600">{course.description}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
