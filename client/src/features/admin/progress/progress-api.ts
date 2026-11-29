import { apiRequest } from '@/lib/api-client'
import type { ApiResponse } from '@/types/api-helpers'

// GET /api/classes/:classId/progress → every student of the class, course by course (counts only)
export type ClassProgress = ApiResponse<'/api/classes/{classId}/progress', 'get'>
export type StudentSummary = ClassProgress['students'][number]
export type CourseCount = StudentSummary['courses'][number]

// GET /api/users/:userId/progress → one student, course by course, lesson by lesson
export type StudentProgress = ApiResponse<'/api/users/{userId}/progress', 'get'>
export type StudentCourseProgress = StudentProgress['courses'][number]

export function getClassProgress(classId: number): Promise<ClassProgress> {
  return apiRequest<ClassProgress>(`/api/classes/${classId}/progress`)
}

export function getStudentProgress(userId: number): Promise<StudentProgress> {
  return apiRequest<StudentProgress>(`/api/users/${userId}/progress`)
}
