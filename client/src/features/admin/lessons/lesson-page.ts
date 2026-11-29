import { ApiError } from '@/lib/api-client'
import type { AdminLesson } from '../courses/courses-api'

// the lesson of the page, found in the list of the course (GET /api/courses/:courseId/lessons).
// undefined = not in this course (wrong URL, or archived)
export function findLesson(lessons: AdminLesson[], lessonId: number): AdminLesson | undefined {
  return lessons.find((lesson) => lesson.id === lessonId)
}

// GET /api/lessons/:lessonId/exam answers 404 when the lesson has no MCQ yet:
// for this page it is a normal case ("No MCQ yet"), not an error
export function hasNoMcq(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404
}
