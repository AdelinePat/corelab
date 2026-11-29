import type { StudentExam } from '@/types/student'

// A function that gives a number between 0 (included) and 1 (excluded), like Math.random.
// The tests pass their own, to get always the same order.
export type Random = () => number

// Fisher-Yates: every order has the same chance. Returns a NEW array.
export function shuffle<T>(items: readonly T[], random: Random = Math.random): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

// Mixes the choices of every question, so the correct answer is not always at
// the same place (the server stores them in the order of the CSV file).
// The questions keep their order. Answers are sent by id, so the order changes nothing for the score.
export function shuffleChoices(exam: StudentExam, random: Random = Math.random): StudentExam {
  return {
    ...exam,
    questions: exam.questions.map((question) => ({ ...question, choices: shuffle(question.choices, random) })),
  }
}
