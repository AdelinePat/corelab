import { describe, it, expect } from 'vitest'
import type { ClassProgress } from '../progress/progress-api'
import { classSummary, countCurrentMcqs, latestMcqs } from './dashboard-stats'

function student(userId: number, courses: { passed: number; total: number }[]): ClassProgress['students'][number] {
  return {
    userId,
    firstname: `First ${userId}`,
    lastname: `Last ${userId}`,
    courses: courses.map((course, index) => ({
      courseId: index + 1,
      title: `Course ${index + 1}`,
      ...course,
      percent: course.total === 0 ? null : Math.round((course.passed * 100) / course.total),
    })),
  }
}

function classProgress(students: ClassProgress['students']): ClassProgress {
  return { classId: 1, className: 'B3', students }
}

describe('classSummary', () => {
  it('should add up every student and every course of the class', () => {
    const summary = classSummary(
      classProgress([
        student(1, [{ passed: 2, total: 4 }, { passed: 1, total: 1 }]),
        student(2, [{ passed: 4, total: 4 }, { passed: 1, total: 1 }]),
      ]),
    )
    expect(summary).toMatchObject({ studentCount: 2, passed: 8, total: 10, percent: 80 })
  })

  it('should count the students under 50 % as behind', () => {
    const summary = classSummary(
      classProgress([
        student(1, [{ passed: 1, total: 4 }]), // 25 %: behind
        student(2, [{ passed: 2, total: 4 }]), // 50 %: not behind
        student(3, [{ passed: 4, total: 4 }]),
      ]),
    )
    expect(summary.behindCount).toBe(1)
  })

  it('should not count as behind a student who has nothing to do yet', () => {
    const summary = classSummary(classProgress([student(1, [{ passed: 0, total: 0 }]), student(2, [])]))
    expect(summary).toMatchObject({ behindCount: 0, percent: null })
  })

  it('should give an empty class 0 students and no percentage', () => {
    expect(classSummary(classProgress([]))).toEqual({
      studentCount: 0,
      behindCount: 0,
      passed: 0,
      total: 0,
      percent: null,
    })
  })
})

describe('countCurrentMcqs', () => {
  it('should only count the current versions', () => {
    expect(countCurrentMcqs([{ isCurrent: true }, { isCurrent: false }, { isCurrent: true }])).toBe(2)
  })
})

describe('latestMcqs', () => {
  const mcqs = [
    { examId: 1, createdAt: '2026-11-01T10:00:00.000Z' },
    { examId: 2, createdAt: '2026-11-20T10:00:00.000Z' },
    { examId: 3, createdAt: '2026-11-20T10:00:00.000Z' },
    { examId: 4, createdAt: '2026-11-10T10:00:00.000Z' },
  ]

  it('should give the most recent first, the highest id first on the same date', () => {
    expect(latestMcqs(mcqs, 3).map((mcq) => mcq.examId)).toEqual([3, 2, 4])
  })

  it('should not change the list it was given', () => {
    latestMcqs(mcqs, 2)
    expect(mcqs.map((mcq) => mcq.examId)).toEqual([1, 2, 3, 4])
  })
})
