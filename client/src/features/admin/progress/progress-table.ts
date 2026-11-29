import type { CourseCount, StudentSummary } from './progress-api'

export type CourseColumn = { courseId: number; title: string }

// the columns of the class table: every course that appears for at least one student
export function courseColumns(students: StudentSummary[]): CourseColumn[] {
  const columns = new Map<number, string>()
  for (const student of students) {
    for (const course of student.courses) columns.set(course.courseId, course.title)
  }
  return [...columns].map(([courseId, title]) => ({ courseId, title })).sort((a, b) => a.courseId - b.courseId)
}

export type Total = { passed: number; total: number; percent: number | null }

// all courses together: steps passed out of steps with an MCQ (null % when there is none)
export function totalOf(courses: Pick<CourseCount, 'passed' | 'total'>[]): Total {
  const passed = courses.reduce((sum, course) => sum + course.passed, 0)
  const total = courses.reduce((sum, course) => sum + course.total, 0)
  return { passed, total, percent: total === 0 ? null : Math.round((passed * 100) / total) }
}

// by last name then first name, a NEW array
export function sortStudents<T extends { firstname: string; lastname: string }>(students: T[]): T[] {
  return [...students].sort((a, b) => a.lastname.localeCompare(b.lastname) || a.firstname.localeCompare(b.firstname))
}

// the colour of a percentage: never the only sign (the number is always written next to it)
export function percentTone(percent: number | null): string {
  if (percent === null) return 'bg-slate-100 text-slate-600'
  if (percent >= 100) return 'bg-jade/20 text-emerald-900'
  if (percent >= 50) return 'bg-sky/30 text-slate-900'
  return 'bg-tangerine/20 text-orange-900'
}
