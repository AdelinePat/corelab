import { apiRequest } from '@/lib/api-client'
import type { ApiResponse } from '@/types/api-helpers'
import type { LessonAndContent } from '@/types/lesson-content'
import type { AdminCourse } from '../classes/classes-api'

// a lesson without class context: id, course, title, position
export type AdminLesson = ApiResponse<'/api/courses/{courseId}/lessons/import', 'post', 201>

export type NewCourseForm = { title: string; description: string }
export type LessonFields = { title: string; position: number }

// POST /api/courses → 201. 409 when a course already has this title.
// An empty description is sent as "no description" (the server refuses "").
export function createCourse(form: NewCourseForm): Promise<AdminCourse> {
  const description = form.description.trim()
  return apiRequest<AdminCourse>('/api/courses', {
    method: 'POST',
    json: { title: form.title.trim(), ...(description ? { description } : {}) },
  })
}

export function getCourse(courseId: number): Promise<AdminCourse> {
  return apiRequest<AdminCourse>(`/api/courses/${courseId}`)
}

// GET /api/courses/:courseId/lessons: every lesson of a course, without class.
// Asked to Adeline (the server does not have it yet): until then this call fails
// and the page says so.
export function listCourseLessons(courseId: number): Promise<AdminLesson[]> {
  return apiRequest<AdminLesson[]>(`/api/courses/${courseId}/lessons`)
}

// POST /api/courses/:courseId/lessons/import (multipart: title, position, file) → 201 the lesson.
// 422 when the HTML gives no content, 409 when the course already has a lesson with this title.
export function importLesson(courseId: number, fields: LessonFields, file: File): Promise<AdminLesson> {
  const formData = new FormData()
  // the text fields BEFORE the file: the server reads the multipart in order
  formData.append('title', fields.title.trim())
  formData.append('position', String(fields.position))
  formData.append('file', file)
  return apiRequest<AdminLesson>(`/api/courses/${courseId}/lessons/import`, { method: 'POST', formData })
}

// PUT /api/lessons/:lessonId → the lesson with its new title / position
export function updateLesson(lesson: AdminLesson, fields: LessonFields): Promise<AdminLesson> {
  return apiRequest<AdminLesson>(`/api/lessons/${lesson.id}`, {
    method: 'PUT',
    json: { courseId: lesson.courseId, title: fields.title.trim(), position: fields.position },
  })
}

// the copy made by POST /api/lessons/:lessonId/duplicate: the new lesson + whether its MCQ came along
export type DuplicatedLesson = ApiResponse<'/api/lessons/{lessonId}/duplicate', 'post', 201>

// POST /api/lessons/:lessonId/duplicate → 201 the copy ("<title> (copy)", last of the target course).
// The content and the current MCQ are copied; release dates, reads and attempts are not.
export function duplicateLesson(lessonId: number, courseId: number): Promise<DuplicatedLesson> {
  return apiRequest<DuplicatedLesson>(`/api/lessons/${lessonId}/duplicate`, { method: 'POST', json: { courseId } })
}

// GET /api/lessons/:lessonId → metadata + content, to preview the imported lesson
export function getLessonForAdmin(lessonId: number): Promise<LessonAndContent> {
  return apiRequest<LessonAndContent>(`/api/lessons/${lessonId}`)
}

// PUT /api/lessons/:lessonId/content: replaces ALL the content of the lesson.
// updatedAt = the version the admin started from: if someone saved in between,
// the server answers 409 instead of erasing their changes.
export type LessonContentUpdate = {
  schemaVersion: number
  updatedAt: string | null
  blocks: LessonAndContent['content']['blocks']
}

export function updateLessonContent(lessonId: number, update: LessonContentUpdate): Promise<unknown> {
  return apiRequest<unknown>(`/api/lessons/${lessonId}/content`, { method: 'PUT', json: update })
}
