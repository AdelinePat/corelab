import { isCompleted, type LessonWithStatus } from './lesson-status'

export type Completion = { completed: number; total: number; percent: number }

// Every lesson of the course counts, with an MCQ or not:
// - with an MCQ: completed when the MCQ is passed
// - without MCQ: completed when the student marked it as read
// Computed from the lessons we show, so the number always matches the list.
export function computeCompletion(lessons: Pick<LessonWithStatus, 'status'>[]): Completion {
  const total = lessons.length
  const completed = lessons.filter((lesson) => isCompleted(lesson.status)).length
  const percent = total === 0 ? 0 : Math.round((completed * 100) / total)
  return { completed, total, percent }
}

// "0 % · 0 of 1 lesson completed"
export function completionText({ completed, total, percent }: Completion): string {
  if (total === 0) return 'No lesson in this course yet'
  const lessons = total === 1 ? 'lesson' : 'lessons'
  return `${percent} % · ${completed} of ${total} ${lessons} completed`
}
