import type { AdminCourse } from '../classes/classes-api'
import type { DuplicatedLesson } from '../courses/courses-api'

export type CourseOption = { id: number; label: string }

// the courses the copy can go to: the current course first (the default choice),
// then the others by title
export function courseOptions(courses: AdminCourse[], currentCourseId: number): CourseOption[] {
  const current = courses.filter((course) => course.id === currentCourseId)
  const others = courses
    .filter((course) => course.id !== currentCourseId)
    .sort((a, b) => a.title.localeCompare(b.title))

  return [
    ...current.map((course) => ({ id: course.id, label: `${course.title} (this course)` })),
    ...others.map((course) => ({ id: course.id, label: course.title })),
  ]
}

// the admin page of the new lesson, where the admin lands after the copy
export function copyPagePath(copy: Pick<DuplicatedLesson, 'id' | 'courseId'>): string {
  return `/admin/courses/${copy.courseId}/lessons/${copy.id}`
}
