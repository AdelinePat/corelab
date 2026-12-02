import { apiRequest } from '@/lib/api-client'
import type { ApiResponse } from '@/types/api-helpers'

// the types come from the server's OpenAPI document (npm run api:types)
export type ExamHistory = ApiResponse<'/api/me/exam-history', 'get'>
export type ExamAttempt = ExamHistory['courses'][number]['lessons'][number]['attempts'][number]
export type ExamAttemptDetail = ApiResponse<'/api/exam-attempts/{attemptId}', 'get'>
export type AttemptQuestion = ExamAttemptDetail['questions'][number]

// GET /api/me/exam-history : every attempt of the student, course → lesson → attempts
export function getMyExamHistory(): Promise<ExamHistory> {
  return apiRequest<ExamHistory>('/api/me/exam-history')
}

// GET /api/users/:userId/exam-history (admin)
export function getStudentExamHistory(userId: number): Promise<ExamHistory> {
  return apiRequest<ExamHistory>(`/api/users/${userId}/exam-history`)
}

// GET /api/exam-attempts/:attemptId (admin): what was ticked, right and wrong answers
export function getExamAttemptDetail(attemptId: number): Promise<ExamAttemptDetail> {
  return apiRequest<ExamAttemptDetail>(`/api/exam-attempts/${attemptId}`)
}
