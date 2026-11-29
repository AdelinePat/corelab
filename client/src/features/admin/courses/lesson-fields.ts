import type { AdminLesson, LessonFields } from './courses-api'

// the position proposed for a new lesson: after the last one (1 for the first)
export function nextPosition(lessons: Pick<AdminLesson, 'position'>[]): number {
  return lessons.reduce((max, lesson) => Math.max(max, lesson.position), 0) + 1
}

// the same rules as the server (title 1 to 255 characters, position a whole number from 1),
// to say what is wrong BEFORE sending. Returns null when everything is fine.
export function lessonFieldsProblem(title: string, position: string): string | null {
  const cleanTitle = title.trim()
  if (cleanTitle.length === 0) return 'Give the lesson a title.'
  if (cleanTitle.length > 255) return 'The title is too long (255 characters at most).'
  const number = Number(position)
  if (!Number.isInteger(number) || number < 1) return 'The position is a whole number, from 1.'
  return null
}

export function toLessonFields(title: string, position: string): LessonFields {
  return { title: title.trim(), position: Number(position) }
}

// lessons in their order, a NEW array (never sort the cached list itself)
export function sortLessons<T extends Pick<AdminLesson, 'position' | 'id'>>(lessons: T[]): T[] {
  return [...lessons].sort((a, b) => a.position - b.position || a.id - b.id)
}
