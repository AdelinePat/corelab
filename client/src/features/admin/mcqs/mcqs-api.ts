import { apiRequest } from '@/lib/api-client'
import type { ApiResponse } from '@/types/api-helpers'

// GET /api/exams: one line per MCQ version (no questions). isCurrent = the version students take.
// maxScore = number of questions (1 point each), passThreshold in points.
export type McqVersion = ApiResponse<'/api/exams', 'get'>[number]
// GET /api/exams/:examId: one version with its questions AND the correct answers (admin only)
export type McqWithAnswers = ApiResponse<'/api/exams/{examId}', 'get'>
export type CreatedMcq = ApiResponse<'/api/lessons/{lessonId}/exam/import', 'post', 201>

export type McqFields = { title: string; passThreshold: number }

export function listMcqs(): Promise<McqVersion[]> {
  return apiRequest<McqVersion[]>('/api/exams')
}

export function getMcq(examId: number): Promise<McqWithAnswers> {
  return apiRequest<McqWithAnswers>(`/api/exams/${examId}`)
}

// GET /api/lessons/:lessonId/exam → the current version of the lesson's MCQ, with the answers.
// 404 = this lesson has no MCQ yet (not an error for the page)
export type LessonMcq = ApiResponse<'/api/lessons/{lessonId}/exam', 'get'>

export function getLessonMcq(lessonId: number): Promise<LessonMcq> {
  return apiRequest<LessonMcq>(`/api/lessons/${lessonId}/exam`)
}

// POST /api/lessons/:lessonId/exam/import (multipart: title, passThreshold, file) → 201.
// A new import on a lesson that has an MCQ creates a NEW version (the old attempts keep theirs).
// 422: invalid CSV (details [{ line, message }]) or threshold above the number of questions.
// 409: the file is identical to the current version.
export function importMcq(lessonId: number, fields: McqFields, file: File): Promise<CreatedMcq> {
  const formData = new FormData()
  formData.append('title', fields.title.trim()) // text fields before the file
  formData.append('passThreshold', String(fields.passThreshold))
  formData.append('file', file)
  return apiRequest<CreatedMcq>(`/api/lessons/${lessonId}/exam/import`, { method: 'POST', formData })
}

// PUT /api/exams/:examId → the version with its new threshold
export function updateThreshold(examId: number, passThreshold: number): Promise<unknown> {
  return apiRequest<unknown>(`/api/exams/${examId}`, { method: 'PUT', json: { passThreshold } })
}
