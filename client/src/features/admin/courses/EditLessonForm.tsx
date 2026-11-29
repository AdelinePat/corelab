import { useState, type FormEvent } from 'react'
import { Button } from '@/components/Button'
import { FormError } from '@/components/FormError'
import { toFormError } from '@/features/auth/error-message'
import type { AdminLesson } from './courses-api'
import { lessonFieldsProblem, toLessonFields } from './lesson-fields'
import { useUpdateLesson } from './use-admin-courses'

// rename / move a lesson: PUT /api/lessons/:lessonId
export function EditLessonForm({ courseId, lesson, onDone }: { courseId: number; lesson: AdminLesson; onDone: () => void }) {
  const update = useUpdateLesson(courseId)
  const [title, setTitle] = useState(lesson.title)
  const [position, setPosition] = useState(String(lesson.position))
  const problem = lessonFieldsProblem(title, position)

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (problem) return
    update.mutate({ lesson, fields: toLessonFields(title, position) }, { onSuccess: onDone })
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1">
          <span className="font-medium">Position</span>
          <input
            type="number"
            min={1}
            step={1}
            value={position}
            onChange={(event) => setPosition(event.target.value)}
            className="h-9 w-20 rounded-md border border-slate-400 px-2"
          />
        </label>
        <label className="flex min-w-48 flex-1 flex-col gap-1">
          <span className="font-medium">Title</span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={255}
            autoFocus
            className="h-9 rounded-md border border-slate-400 px-2"
          />
        </label>
        <Button type="submit" disabled={!!problem || update.isPending}>
          {update.isPending ? 'Saving…' : 'Save'}
        </Button>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
      </div>
      {problem && <p className="text-red-700">{problem}</p>}
      {update.isError && <FormError {...toFormError(update.error)} />}
    </form>
  )
}
