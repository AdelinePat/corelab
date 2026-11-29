import { useState, type FormEvent } from 'react'
import { Button } from '@/components/Button'
import { FormError } from '@/components/FormError'
import { toFormError } from '@/features/auth/error-message'
import { thresholdProblem } from './mcq-helpers'
import { useUpdateThreshold } from './use-mcqs'

type ThresholdExam = { examId: number; passThreshold: number; maxScore: number }

// change the threshold of one MCQ version: PUT /api/exams/:examId
// (used on the MCQs page and on the admin page of a lesson)
export function ThresholdForm({ exam, onDone }: { exam: ThresholdExam; onDone: () => void }) {
  const update = useUpdateThreshold()
  const [value, setValue] = useState(String(exam.passThreshold))
  const problem = thresholdProblem(value, exam.maxScore)

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (problem) return
    update.mutate({ examId: exam.examId, passThreshold: Number(value) }, { onSuccess: onDone })
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2 border-t border-slate-200 p-3 text-sm">
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1">
          <span className="font-medium">New threshold (0 to {exam.maxScore})</span>
          <input
            type="number"
            min={0}
            max={exam.maxScore}
            step={1}
            value={value}
            onChange={(event) => setValue(event.target.value)}
            autoFocus
            className="h-9 w-28 rounded-md border border-slate-400 px-2"
          />
        </label>
        <Button type="submit" disabled={!!problem || update.isPending}>
          {update.isPending ? 'Saving…' : 'Save'}
        </Button>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
      </div>
      <p className="text-slate-600">The past attempts keep their result: a new threshold only counts for the next attempts.</p>
      {problem && <p className="text-red-700">{problem}</p>}
      {update.isError && <FormError {...toFormError(update.error)} />}
    </form>
  )
}
