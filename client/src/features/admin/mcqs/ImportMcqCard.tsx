import { useState, type FormEvent } from 'react'
import { Button } from '@/components/Button'
import { FormError } from '@/components/FormError'
import { toFormError } from '@/features/auth/error-message'
import { useAllCourses } from '../classes/use-classes'
import { useCourseLessons } from '../courses/use-admin-courses'
import { importErrorLines } from '../import-problems'
import type { CreatedMcq } from './mcqs-api'
import { useImportMcq } from './use-mcqs'

const SAMPLE_CSV =
  'question_number;question;choice;is_correct\n' +
  '1;What is PHP?;A server-side language;true\n' +
  '1;What is PHP?;A database;false\n' +
  '2;Which tags open PHP code?;<?php;true\n' +
  '2;Which tags open PHP code?;<?=;true\n' +
  '2;Which tags open PHP code?;<php>;false\n'

// the lesson to attach the MCQ to. Prefilled by "New version" in the table.
export type LessonChoice = { courseId: number; lessonId: number }

type ImportMcqCardProps = { preset: LessonChoice | null }

// POST /api/lessons/:lessonId/exam/import
export function ImportMcqCard({ preset }: ImportMcqCardProps) {
  const courses = useAllCourses()
  const importMcq = useImportMcq()
  // the selects keep TEXT (an empty <option> = nothing chosen); the preset is the starting value
  const [courseId, setCourseId] = useState(preset ? String(preset.courseId) : '')
  const [lessonId, setLessonId] = useState(preset ? String(preset.lessonId) : '')
  const [title, setTitle] = useState('')
  const [threshold, setThreshold] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [inputKey, setInputKey] = useState(0)
  const [created, setCreated] = useState<CreatedMcq | null>(null)

  // the lessons of the chosen course (route asked to Adeline: until it exists, type the lesson id)
  const lessons = useCourseLessons(Number(courseId) || 0)

  const thresholdNumber = Number(threshold)
  const ready =
    Number(lessonId) > 0 && title.trim() !== '' && threshold !== '' && Number.isInteger(thresholdNumber) && thresholdNumber >= 0 && file

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!ready || !file) return
    setCreated(null)
    importMcq.mutate(
      { lessonId: Number(lessonId), fields: { title, passThreshold: thresholdNumber }, file },
      {
        onSuccess: (mcq) => {
          setCreated(mcq)
          setTitle('')
          setThreshold('')
          setFile(null)
          setInputKey((key) => key + 1)
        },
      },
    )
  }

  const problems = importMcq.isError ? importErrorLines(importMcq.error) : []
  const formError = importMcq.isError ? toFormError(importMcq.error) : null

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-5 text-sm">
      <h2 className="text-lg font-semibold">Import an MCQ</h2>
      <p className="text-slate-600">
        A CSV file with a <code>;</code> separator: <code>question_number</code>, <code>question</code>,{' '}
        <code>choice</code>, <code>is_correct</code> (<code>true</code>/<code>false</code>), one line per choice. Each
        question needs at least one correct and one wrong choice, and is worth 1 point.{' '}
        <a
          href={`data:text/csv;charset=utf-8,${encodeURIComponent(SAMPLE_CSV)}`}
          download="mcq-sample.csv"
          className="text-primary underline"
        >
          Download a sample file
        </a>
      </p>
      <p className="text-slate-600">
        If the lesson already has an MCQ, this creates a new version: students take the new one, their old results are
        kept.
      </p>

      <div className="flex flex-wrap gap-3">
        <label className="flex flex-col gap-1">
          <span className="font-medium">Course</span>
          <select
            value={courseId}
            onChange={(event) => {
              setCourseId(event.target.value)
              setLessonId('') // a lesson of another course makes no sense any more
            }}
            className="h-10 w-56 rounded-md border border-slate-400 bg-white px-2"
          >
            <option value="">Choose a course</option>
            {(courses.data ?? []).map((course) => (
              <option key={course.id} value={course.id}>
                {course.title}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">Lesson</span>
          {courseId !== '' && lessons.isSuccess ? (
            <select
              value={lessonId}
              onChange={(event) => setLessonId(event.target.value)}
              className="h-10 w-56 rounded-md border border-slate-400 bg-white px-2"
            >
              <option value="">Choose a lesson</option>
              {lessons.data.map((lesson) => (
                <option key={lesson.id} value={lesson.id}>
                  {lesson.position}. {lesson.title}
                </option>
              ))}
            </select>
          ) : (
            // fallback while GET /api/courses/:id/lessons does not exist: the lesson id
            <input
              type="number"
              min={1}
              value={lessonId}
              onChange={(event) => setLessonId(event.target.value)}
              placeholder="Lesson id"
              className="h-10 w-32 rounded-md border border-slate-400 px-3"
            />
          )}
        </label>
      </div>

      <div className="flex flex-wrap gap-3">
        <label className="flex flex-col gap-1">
          <span className="font-medium">MCQ title</span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={255}
            className="h-10 w-64 rounded-md border border-slate-400 px-3"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="font-medium">Threshold (points)</span>
          <input
            type="number"
            min={0}
            step={1}
            value={threshold}
            onChange={(event) => setThreshold(event.target.value)}
            className="h-10 w-28 rounded-md border border-slate-400 px-3"
          />
        </label>
      </div>
      <p className="text-slate-500">The threshold cannot be above the number of questions of the file.</p>

      <label className="flex flex-col gap-1">
        <span className="font-medium">CSV file</span>
        <input
          key={inputKey}
          type="file"
          accept=".csv,text/csv"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          className="file:mr-3 file:rounded-md file:border file:border-slate-400 file:bg-white file:px-3 file:py-2"
        />
      </label>

      <Button type="submit" disabled={!ready || importMcq.isPending} className="self-start">
        {importMcq.isPending ? 'Importing…' : 'Import'}
      </Button>
      {formError && <FormError message={formError.message} items={problems.length > 0 ? problems : formError.items} />}
      {created && (
        <p role="status" className="rounded-md border border-jade bg-jade/10 px-3 py-2 text-emerald-900">
          ✓ MCQ imported (version {created.version}, threshold {created.passThreshold}).
        </p>
      )}
    </form>
  )
}
