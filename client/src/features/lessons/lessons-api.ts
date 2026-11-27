import { apiRequest } from '@/lib/api-client'
import type { LessonAndContent } from '@/types/lesson-content'

// 404 when the lesson is locked, not released yet, or not in my class's courses
export function getMyLesson(courseId: number, lessonId: number): Promise<LessonAndContent> {
  return apiRequest<LessonAndContent>(`/api/me/courses/${courseId}/lessons/${lessonId}`)
}
