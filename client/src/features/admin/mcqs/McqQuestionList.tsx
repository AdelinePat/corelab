import { FormError } from '@/components/FormError'
import { toFormError } from '@/features/auth/error-message'
import type { McqWithAnswers } from './mcqs-api'
import { useMcq } from './use-mcqs'

// the questions of an MCQ with the correct answers (admin only).
// ✓ / ✗ AND a hidden text for screen readers: never the colour alone
export function McqQuestionList({ questions }: { questions: McqWithAnswers['questions'] }) {
  return (
    <ol className="flex list-decimal flex-col gap-3 border-t border-slate-200 p-3 pl-8 text-sm">
      {questions.map((question) => (
        <li key={question.questionId}>
          <p className="font-medium">{question.prompt}</p>
          <ul className="mt-1 flex flex-col gap-1">
            {question.choices.map((choice) => (
              <li key={choice.choiceId} className={choice.isCorrect ? 'font-medium text-emerald-800' : 'text-slate-600'}>
                {choice.isCorrect ? '✓ ' : '✗ '}
                {choice.label}
                <span className="sr-only">{choice.isCorrect ? ' (correct)' : ' (wrong)'}</span>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  )
}

// the same, for a version we only know by its id (MCQs page)
export function McqQuestions({ examId }: { examId: number }) {
  const mcq = useMcq(examId)
  if (mcq.isPending) return <p className="border-t border-slate-200 p-3 text-sm text-slate-600">Loading the questions…</p>
  if (mcq.isError) {
    return (
      <div className="border-t border-slate-200 p-3">
        <FormError {...toFormError(mcq.error)} />
      </div>
    )
  }
  return <McqQuestionList questions={mcq.data.questions} />
}
