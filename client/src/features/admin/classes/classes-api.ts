import { apiRequest } from '@/lib/api-client'
import type { ApiResponse } from '@/types/api-helpers'
import type { ClassRoom, ClassWithMembers } from '@/types/admin'

export type AdminCourse = ApiResponse<'/api/courses', 'get'>[number]
// a lesson of a course, with its release date for ONE class (null = open as soon as the course is assigned)
export type ClassLesson = ApiResponse<'/api/classes/{classId}/courses/{courseId}/lessons', 'get'>[number]

// ---------- classes ----------

export function listClasses(): Promise<ClassRoom[]> {
  return apiRequest<ClassRoom[]>('/api/classes')
}

export function getClass(classId: number): Promise<ClassWithMembers> {
  return apiRequest<ClassWithMembers>(`/api/classes/${classId}`)
}

// 409 when another class already has this name
export function createClass(name: string): Promise<ClassRoom> {
  return apiRequest<ClassRoom>('/api/classes', { method: 'POST', json: { name } })
}

export function renameClass(classId: number, name: string): Promise<ClassRoom> {
  return apiRequest<ClassRoom>(`/api/classes/${classId}`, { method: 'PUT', json: { name } })
}

// ---------- members ----------

// 422 with details.problems = [{ userId, reason }] when a user cannot join (see member-problems.ts)
export function addMembers(classId: number, userIds: number[]): Promise<void> {
  return apiRequest<void>(`/api/classes/${classId}/members`, { method: 'POST', json: { userIds } })
}

export function removeMembers(classId: number, userIds: number[]): Promise<void> {
  return apiRequest<void>(`/api/classes/${classId}/members`, { method: 'DELETE', json: { userIds } })
}

// ---------- courses of a class ----------

export function listAllCourses(): Promise<AdminCourse[]> {
  return apiRequest<AdminCourse[]>('/api/courses')
}

export function listClassCourses(classId: number): Promise<AdminCourse[]> {
  return apiRequest<AdminCourse[]>(`/api/classes/${classId}/courses`)
}

export function assignCourses(classId: number, courseIds: number[]): Promise<void> {
  return apiRequest<void>(`/api/classes/${classId}/courses`, { method: 'POST', json: { courseIds } })
}

// the server also deletes the release dates of the course's lessons for this class
export function unassignCourses(classId: number, courseIds: number[]): Promise<void> {
  return apiRequest<void>(`/api/classes/${classId}/courses`, { method: 'DELETE', json: { courseIds } })
}

// ---------- release dates ----------

export function listClassCourseLessons(classId: number, courseId: number): Promise<ClassLesson[]> {
  return apiRequest<ClassLesson[]>(`/api/classes/${classId}/courses/${courseId}/lessons`)
}

// availableFrom: ISO date in UTC, or null = no restriction (open now)
export function setLessonRelease(classId: number, lessonId: number, availableFrom: string | null): Promise<unknown> {
  return apiRequest<unknown>(`/api/classes/${classId}/lessons/${lessonId}/release`, {
    method: 'PUT',
    json: { availableFrom },
  })
}
