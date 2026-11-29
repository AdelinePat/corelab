import { useState } from 'react'
import { Button } from '@/components/Button'
import { FormError } from '@/components/FormError'
import { toFormError } from '@/features/auth/error-message'
import { formatDateTime } from '@/lib/format'
import { setLessonRelease, type ClassLesson } from './classes-api'
import { fromLocalInput, toLocalInput } from './class-helpers'
import { useClassChange, useClassCourseLessons } from './use-classes'

// the lessons of one course, with their release date for this class
export function LessonSchedule({ classId, courseId }: { classId: number; courseId: number }) {
  const lessons = useClassCourseLessons(classId, courseId)

  if (lessons.isPending) return <p className="border-t border-slate-200 p-3 text-slate-600">Loading the lessons…</p>
  if (lessons.isError) {
    return (
      <div className="border-t border-slate-200 p-3">
        <FormError {...toFormError(lessons.error)} />
      </div>
    )
  }
  // a course without lessons comes back as one line with no id: nothing to schedule
  const real = lessons.data.filter((lesson) => lesson.id != null)
  if (real.length === 0) return <p className="border-t border-slate-200 p-3 text-slate-600">This course has no lesson yet.</p>

  return (
    <ol className="divide-y divide-slate-200 border-t border-slate-200">
      {real.map((lesson) => (
        // key with the date: when the server sends a new date, the row starts again from it
        <LessonRow key={`${lesson.id}-${lesson.availableFrom}`} classId={classId} lesson={lesson} />
      ))}
    </ol>
  )
}

function LessonRow({ classId, lesson }: { classId: number; lesson: ClassLesson }) {
  const save = useClassChange(classId, (availableFrom: string | null) =>
    setLessonRelease(classId, lesson.id, availableFrom),
  )
  // what is typed in the field, before "Save"
  const [value, setValue] = useState(toLocalInput(lesson.availableFrom))
  const changed = value !== toLocalInput(lesson.availableFrom)
  const opensLater = lesson.availableFrom !== null && new Date(lesson.availableFrom) > new Date()

  return (
    <li className="flex flex-col gap-2 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">
          {lesson.position}. {lesson.title}
        </span>
        <span className="text-slate-600">
          {lesson.availableFrom === null
            ? '· open now (no date)'
            : `· ${opensLater ? 'opens' : 'opened'} on ${formatDateTime(lesson.availableFrom)}`}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="datetime-local"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          aria-label={`Release date of ${lesson.title}`}
          className="h-9 rounded-md border border-slate-400 px-2"
        />
        <Button disabled={!changed || save.isPending} onClick={() => save.mutate(fromLocalInput(value))}>
          {save.isPending ? 'Saving…' : 'Save'}
        </Button>
        {lesson.availableFrom !== null && (
          <Button variant="secondary" disabled={save.isPending} onClick={() => save.mutate(null)}>
            Remove the date
          </Button>
        )}
      </div>
      {save.isError && <FormError {...toFormError(save.error)} />}
    </li>
  )
}
