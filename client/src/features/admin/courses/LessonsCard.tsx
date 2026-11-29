import { useState, type FormEvent } from 'react'
import type { UseQueryResult } from '@tanstack/react-query'
import { Button } from '@/components/Button'
import { FormError } from '@/components/FormError'
import { toFormError } from '@/features/auth/error-message'
import { Blocks } from '@/features/lessons/LessonContent'
import type { AdminLesson } from './courses-api'
import { lessonFieldsProblem, sortLessons, toLessonFields } from './lesson-fields'
import { useLessonPreview, useUpdateLesson } from './use-admin-courses'

type LessonsCardProps = { courseId: number; lessons: UseQueryResult<AdminLesson[]> }

// the lessons of the course: rename, move, preview
export function LessonsCard({ courseId, lessons }: LessonsCardProps) {
  const [editingId, setEditingId] = useState<number | null>(null)
  const [previewId, setPreviewId] = useState<number | null>(null)

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-5 text-sm">
      <h2 className="text-lg font-semibold">Lessons</h2>
      {lessons.isPending ? (
        <p className="text-slate-600">Loading the lessons…</p>
      ) : lessons.isError ? (
        <p className="rounded-md border border-citron bg-citron/40 p-3 text-slate-800">
          The list of lessons is not available yet: the server needs the route{' '}
          <code>GET /api/courses/:courseId/lessons</code>. You can already import lessons on the right; they also show
          on the class pages (Release dates).
        </p>
      ) : lessons.data.length === 0 ? (
        <p className="text-slate-600">No lesson yet: import the first one.</p>
      ) : (
        <ol className="divide-y divide-slate-200 rounded-md border border-slate-200">
          {sortLessons(lessons.data).map((lesson) => (
            <li key={lesson.id} className="flex flex-col gap-2 p-3">
              {editingId === lesson.id ? (
                <EditLessonForm courseId={courseId} lesson={lesson} onDone={() => setEditingId(null)} />
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="w-8 text-slate-500">{lesson.position}.</span>
                  <span className="min-w-0 flex-1 font-medium">{lesson.title}</span>
                  <Button variant="secondary" onClick={() => setEditingId(lesson.id)}>
                    Edit
                  </Button>
                  <Button
                    variant="secondary"
                    aria-expanded={previewId === lesson.id}
                    onClick={() => setPreviewId(previewId === lesson.id ? null : lesson.id)}
                  >
                    {previewId === lesson.id ? 'Hide' : 'Preview'}
                  </Button>
                </div>
              )}
              {previewId === lesson.id && <LessonPreview lessonId={lesson.id} />}
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}

function EditLessonForm({ courseId, lesson, onDone }: { courseId: number; lesson: AdminLesson; onDone: () => void }) {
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

// what the students will see (same renderer as the student page)
function LessonPreview({ lessonId }: { lessonId: number }) {
  const lesson = useLessonPreview(lessonId)
  if (lesson.isPending) return <p className="text-slate-600">Loading the preview…</p>
  if (lesson.isError) return <FormError {...toFormError(lesson.error)} />
  const { blocks } = lesson.data.content
  return (
    <div className="max-h-96 overflow-y-auto rounded-md border border-slate-200 bg-slate-50 p-4">
      {blocks.length === 0 ? <p className="text-slate-600">This lesson has no content.</p> : <Blocks blocks={blocks} />}
    </div>
  )
}
