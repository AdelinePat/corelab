import { useState, type FormEvent } from 'react'
import { Button } from '@/components/Button'
import { FormError } from '@/components/FormError'
import { toFormError } from '@/features/auth/error-message'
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

type ImportMcqFormProps = { lessonId: number; hasMcq: boolean; defaultTitle: string }

// POST /api/lessons/:lessonId/exam/import, from the page of the lesson:
// the lesson is already known, the admin only gives the title, the threshold and the file
export function ImportMcqForm({ lessonId, hasMcq, defaultTitle }: ImportMcqFormProps) {
  const importMcq = useImportMcq()
  const [title, setTitle] = useState(defaultTitle)
  const [threshold, setThreshold] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [inputKey, setInputKey] = useState(0) // a new key empties the file input
  const [created, setCreated] = useState<CreatedMcq | null>(null)

  const thresholdNumber = Number(threshold)
  const ready = title.trim() !== '' && threshold !== '' && Number.isInteger(thresholdNumber) && thresholdNumber >= 0 && file

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!ready || !file) return
    setCreated(null)
    importMcq.mutate(
      { lessonId, fields: { title, passThreshold: thresholdNumber }, file },
      {
        onSuccess: (mcq) => {
          setCreated(mcq)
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
      <h2 className="text-lg font-semibold">{hasMcq ? 'Submit a new version of the MCQ' : 'Add an MCQ'}</h2>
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
      {hasMcq && (
        <p className="text-slate-600">
          The new version becomes the current one: students take it from now on, their old results are kept.
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <label className="flex flex-1 flex-col gap-1">
          <span className="font-medium">MCQ title</span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={255}
            className="h-10 min-w-48 rounded-md border border-slate-400 px-3"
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
        {importMcq.isPending ? 'Importing…' : hasMcq ? 'Submit the new version' : 'Import'}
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
