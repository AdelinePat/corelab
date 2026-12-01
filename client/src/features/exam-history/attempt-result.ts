// The points of ONE question, with the same rule as the server (exam-scoring.ts):
// - a wrong choice ticked → 0
// - otherwise: ticked right choices / all right choices (partial points)
type Choice = { isCorrect: boolean; selected: boolean }

export type QuestionOutcome = 'right' | 'partial' | 'wrong'

export function questionPoints(choices: Choice[]): number {
  if (choices.some((choice) => choice.selected && !choice.isCorrect)) return 0
  const rightChoices = choices.filter((choice) => choice.isCorrect)
  if (rightChoices.length === 0) return 0
  const ticked = rightChoices.filter((choice) => choice.selected).length
  return ticked / rightChoices.length
}

export function questionOutcome(choices: Choice[]): QuestionOutcome {
  const points = questionPoints(choices)
  if (points === 1) return 'right'
  if (points > 0) return 'partial'
  return 'wrong'
}

// how many attempts in a whole history (for the counters of the pages)
export function countAttempts(history: { courses: { lessons: { attempts: unknown[] }[] }[] }): number {
  return history.courses.reduce(
    (sum, course) => sum + course.lessons.reduce((inCourse, lesson) => inCourse + lesson.attempts.length, 0),
    0,
  )
}
