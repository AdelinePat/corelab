import type { StudentExam, SubmittedAnswer } from '@/types/student'

// the student's ticks: question id → the choice ids ticked
export type Answers = Record<number, number[]>

// tick or untick one choice (several choices can be correct, so checkboxes)
export function toggleChoice(answers: Answers, questionId: number, choiceId: number): Answers {
  const ticked = answers[questionId] ?? []
  const next = ticked.includes(choiceId) ? ticked.filter((id) => id !== choiceId) : [...ticked, choiceId]
  return { ...answers, [questionId]: next } // a NEW object: React sees the change and shows it again
}

export function countAnswered(exam: StudentExam, answers: Answers): number {
  return exam.questions.filter((question) => (answers[question.questionId] ?? []).length > 0).length
}

// what the server expects: every question, with an empty list when nothing is ticked
export function buildSubmission(exam: StudentExam, answers: Answers): SubmittedAnswer[] {
  return exam.questions.map((question) => ({
    questionId: question.questionId,
    choiceIds: answers[question.questionId] ?? [],
  }))
}

export type RecapLine = { index: number; prompt: string; answered: boolean; tickedCount: number }

// the recap shown before sending: every question, in the order the student saw them
export function answerRecap(exam: StudentExam, answers: Answers): RecapLine[] {
  return exam.questions.map((question, index) => {
    const tickedCount = (answers[question.questionId] ?? []).length
    return { index, prompt: question.prompt, answered: tickedCount > 0, tickedCount }
  })
}
