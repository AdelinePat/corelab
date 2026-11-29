import type { McqVersion } from '../mcqs/mcqs-api'
import type { ClassProgress } from '../progress/progress-api'
import { totalOf, type Total } from '../progress/progress-table'

// a student is "behind" under this completion (the number is always shown next to it)
export const BEHIND_PERCENT = 50

export type ClassSummary = Total & { studentCount: number; behindCount: number }

// one line of the dashboard for a class: all its students and all their courses together.
// Built from GET /api/classes/:classId/progress: no extra route needed.
export function classSummary(progress: ClassProgress): ClassSummary {
  const total = totalOf(progress.students.flatMap((student) => student.courses))
  const behindCount = progress.students.filter((student) => {
    const { percent } = totalOf(student.courses)
    return percent !== null && percent < BEHIND_PERCENT // nothing to do yet = not behind
  }).length
  return { ...total, studentCount: progress.students.length, behindCount }
}

// the MCQs students take today: one per lesson, the current version
export function countCurrentMcqs(mcqs: Pick<McqVersion, 'isCurrent'>[]): number {
  return mcqs.filter((mcq) => mcq.isCurrent).length
}

// the most recent imports first (new MCQs AND new versions), a NEW array
export function latestMcqs<T extends Pick<McqVersion, 'createdAt' | 'examId'>>(mcqs: T[], count: number): T[] {
  return [...mcqs]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.examId - a.examId)
    .slice(0, count)
}
