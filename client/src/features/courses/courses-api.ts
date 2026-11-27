import { apiRequest } from '@/lib/api-client'
import type { Course, CourseProgress, CourseProgressSummary, StudentCourse } from '@/types/student'

export function getMyCourses(): Promise<Course[]> {
  return apiRequest<Course[]>('/api/me/courses')
}

export function getMyProgress(): Promise<CourseProgressSummary[]> {
  return apiRequest<CourseProgressSummary[]>('/api/me/progress')
}

export function getMyCourse(courseId: number): Promise<StudentCourse> {
  return apiRequest<StudentCourse>(`/api/me/courses/${courseId}`)
}

export function getMyCourseProgress(courseId: number): Promise<CourseProgress> {
  return apiRequest<CourseProgress>(`/api/me/courses/${courseId}/progress`)
}
