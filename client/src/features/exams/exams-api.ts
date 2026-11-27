import { apiRequest } from '@/lib/api-client'
import type { ExamResult, StudentExam, SubmittedAnswer } from '@/types/student'

// the current MCQ of a lesson, without the correct answers. 404 = no MCQ (or no access)
export function getMyLessonExam(lessonId: number): Promise<StudentExam> {
  return apiRequest<StudentExam>(`/api/me/lessons/${lessonId}/exam`)
}

// every submission is a new attempt; the server computes the score
export function submitExam(examId: number, answers: SubmittedAnswer[]): Promise<ExamResult> {
  return apiRequest<ExamResult>(`/api/me/exams/${examId}/submit`, {
    method: 'POST',
    json: { answers },
  })
}
