import { useState, type FormEvent } from 'react'
import { Button } from '@/components/Button'
import { FormError } from '@/components/FormError'
import { toFormError } from '@/features/auth/error-message'
import type { AdminLesson } from './courses-api'
import { lessonFieldsProblem, nextPosition, toLessonFields } from './lesson-fields'
import { useImportLesson } from './use-admin-courses'

// a new lesson from an HTML file: POST /api/courses/:courseId/lessons/import
export function ImportLessonCard({ courseId, existing }: { courseId: number; existing: AdminLesson[] }) {
  const importLesson = useImportLesson(courseId)
  const [title, setTitle] = useState('')
  const [position, setPosition] = useState('') // empty = "after the last lesson"
  const [file, setFile] = useState<File | null>(null)
  const [inputKey, setInputKey] = useState(0) // a new key empties the file input
  const [created, setCreated] = useState<AdminLesson | null>(null)

  const proposed = String(nextPosition(existing))
  const problem = lessonFieldsProblem(title, position || proposed)

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (problem || !file) return
    setCreated(null)
    importLesson.mutate(
      { fields: toLessonFields(title, position || proposed), file },
      {
        onSuccess: (lesson) => {
          setCreated(lesson)
          setTitle('')
          setPosition('')
          setFile(null)
          setInputKey((key) => key + 1)
        },
      },
    )
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 self-start rounded-lg border border-slate-200 bg-white p-5 text-sm">
      <h2 className="text-lg font-semibold">Import a lesson</h2>
      <p className="text-slate-600">
        An HTML file. Its headings, paragraphs, lists, tables, code, images and links become the lesson. Scripts and
        styles are dropped.
      </p>
      <label className="flex flex-col gap-1">
        <span className="font-medium">Title</span>
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          maxLength={255}
          className="h-10 rounded-md border border-slate-400 px-3"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-medium">Position</span>
        <input
          type="number"
          min={1}
          step={1}
          value={position}
          onChange={(event) => setPosition(event.target.value)}
          placeholder={proposed}
          className="h-10 w-28 rounded-md border border-slate-400 px-3"
        />
        <span className="text-slate-500">Empty = after the last lesson ({proposed}).</span>
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-medium">HTML file</span>
        <input
          key={inputKey}
          type="file"
          accept=".html,.htm,text/html"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          className="file:mr-3 file:rounded-md file:border file:border-slate-400 file:bg-white file:px-3 file:py-2"
        />
      </label>
      {title && problem && <p className="text-red-700">{problem}</p>}
      <Button type="submit" disabled={!title.trim() || !!problem || !file || importLesson.isPending} className="self-start">
        {importLesson.isPending ? 'Importing…' : 'Import'}
      </Button>
      {importLesson.isError && <FormError {...toFormError(importLesson.error)} />}
      {created && (
        <p role="status" className="rounded-md border border-jade bg-jade/10 px-3 py-2 text-emerald-900">
          ✓ "{created.title}" imported at position {created.position}.
        </p>
      )}
    </form>
  )
}
