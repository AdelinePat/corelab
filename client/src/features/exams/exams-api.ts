import { apiRequest } from '@/lib/api-client'
import type { StudentExam } from '@/types/student'

// the current MCQ of a lesson, without the correct answers. 404 = no MCQ (or no access)
export function getMyLessonExam(lessonId: number): Promise<StudentExam> {
  return apiRequest<StudentExam>(`/api/me/lessons/${lessonId}/exam`)
}
