import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '@/components/Button'
import { ErrorState } from '@/components/ErrorState'
import { FormError } from '@/components/FormError'
import { Spinner } from '@/components/Spinner'
import { toFormError } from '@/features/auth/error-message'
import { useAllCourses } from '../classes/use-classes'
import type { AdminLesson } from '../courses/courses-api'
import { useDuplicateLesson } from '../courses/use-admin-courses'
import { copyPagePath, courseOptions } from './duplicate-lesson'

// copy a lesson (content + current MCQ) into a course chosen by the admin,
// then open the page of the copy
export function DuplicateLessonForm({ lesson, onDone }: { lesson: AdminLesson; onDone: () => void }) {
  const courses = useAllCourses()
  const duplicate = useDuplicateLesson()
  const navigate = useNavigate()
  const [courseId, setCourseId] = useState(lesson.courseId)

  if (courses.isPending) return <Spinner label="Loading the courses…" />
  if (courses.isError) return <ErrorState error={courses.error} />

  const options = courseOptions(courses.data, lesson.courseId)

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    duplicate.mutate(
      { lessonId: lesson.id, courseId },
      {
        onSuccess: (copy) => {
          onDone()
          navigate(copyPagePath(copy))
        },
      },
    )
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2">
      <p className="text-slate-600">
        The copy gets the content and the current MCQ. It is titled “{lesson.title} (copy)” and placed last in the
        course. Release dates and student results are not copied.
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex min-w-48 flex-1 flex-col gap-1">
          <span className="font-medium">Copy into</span>
          <select
            value={courseId}
            onChange={(event) => setCourseId(Number(event.target.value))}
            className="h-9 rounded-md border border-slate-400 bg-white px-2"
          >
            {options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <Button type="submit" disabled={duplicate.isPending}>
          {duplicate.isPending ? 'Duplicating…' : 'Duplicate'}
        </Button>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
      </div>
      {duplicate.isError && <FormError {...toFormError(duplicate.error)} />}
    </form>
  )
}
