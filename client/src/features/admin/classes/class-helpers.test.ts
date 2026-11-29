import { describe, it, expect } from 'vitest'
import { ApiError } from '@/lib/api-client'
import type { AdminUser } from '@/types/admin'
import { fromLocalInput, memberProblemLines, studentsNotInClass, toLocalInput } from './class-helpers'

function student(id: number, firstname: string): AdminUser {
  return { id, firstname, lastname: 'Doe', email: `${firstname}@x.fr`, role: 'student' }
}

describe('memberProblemLines', () => {
  it('should give one line per problem, with the name of the student', () => {
    const error = new ApiError(422, 'Invalid class members', 'VALIDATION_FAILED', {
      problems: [
        { userId: 2, reason: 'ALREADY_IN_ANOTHER_CLASS' },
        { userId: 99, reason: 'NOT_FOUND' },
      ],
    })
    expect(memberProblemLines(error, [student(2, 'Bob')])).toEqual([
      'Bob Doe: already in another class (a student belongs to one class only)',
      'User 99: this account does not exist',
    ])
  })

  it('should give nothing when the error has no problems', () => {
    expect(memberProblemLines(new ApiError(404, 'Class not found'), [])).toEqual([])
    expect(memberProblemLines(new TypeError('Failed to fetch'), [])).toEqual([])
  })
})

describe('studentsNotInClass', () => {
  it('should leave out the students already in the class', () => {
    const members = [{ ...student(1, 'Alice'), isActive: true }]
    expect(studentsNotInClass([student(1, 'Alice'), student(2, 'Bob')], members).map((s) => s.id)).toEqual([2])
  })
})

describe('release date input', () => {
  it('should give back the same moment after a round trip, whatever the time zone', () => {
    const iso = '2026-12-04T08:30:00.000Z'
    expect(fromLocalInput(toLocalInput(iso))).toBe(iso)
  })

  it('should use an empty field for "no date", both ways', () => {
    expect(toLocalInput(null)).toBe('')
    expect(fromLocalInput('')).toBeNull()
  })

  it('should refuse a value that is not a date', () => {
    expect(fromLocalInput('not a date')).toBeNull()
  })
})
