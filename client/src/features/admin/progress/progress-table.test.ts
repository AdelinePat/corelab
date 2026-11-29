import { describe, it, expect } from 'vitest'
import type { StudentSummary } from './progress-api'
import { courseColumns, percentTone, sortStudents, totalOf } from './progress-table'

function student(userId: number, lastname: string, courses: [number, string, number, number][]): StudentSummary {
  return {
    userId,
    firstname: 'X',
    lastname,
    courses: courses.map(([courseId, title, passed, total]) => ({
      courseId,
      title,
      passed,
      total,
      percent: total === 0 ? null : Math.round((passed * 100) / total),
    })),
  }
}

describe('courseColumns', () => {
  it('should list every course once, sorted by id', () => {
    const students = [student(1, 'A', [[2, 'Docker', 0, 1]]), student(2, 'B', [[1, 'PHP', 1, 3], [2, 'Docker', 1, 1]])]
    expect(courseColumns(students)).toEqual([
      { courseId: 1, title: 'PHP' },
      { courseId: 2, title: 'Docker' },
    ])
  })
})

describe('totalOf', () => {
  it('should add the courses together', () => {
    expect(totalOf([{ passed: 1, total: 3 }, { passed: 1, total: 1 }])).toEqual({ passed: 2, total: 4, percent: 50 })
  })

  it('should give no percent when there is no MCQ at all', () => {
    expect(totalOf([])).toEqual({ passed: 0, total: 0, percent: null })
  })
})

describe('sortStudents', () => {
  it('should sort by last name without changing the list it gets', () => {
    const students = [student(1, 'Martin', []), student(2, 'Durand', [])]
    expect(sortStudents(students).map((s) => s.userId)).toEqual([2, 1])
    expect(students.map((s) => s.userId)).toEqual([1, 2])
  })
})

describe('percentTone', () => {
  it('should give a tone for each level', () => {
    expect(percentTone(null)).toContain('slate')
    expect(percentTone(100)).toContain('jade')
    expect(percentTone(60)).toContain('sky')
    expect(percentTone(10)).toContain('tangerine')
  })
})
