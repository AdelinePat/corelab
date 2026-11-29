import { describe, it, expect } from 'vitest'
import { ApiError } from '@/lib/api-client'
import type { AdminUser } from '@/types/admin'
import {
  fromLocalInput,
  keepExisting,
  memberProblemLines,
  studentsNotInClass,
  toggleAll,
  toggleId,
  toLocalInput,
} from './class-helpers'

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

describe('toggleId', () => {
  it('should add an id that is not ticked yet', () => {
    expect(toggleId([1, 2], 3)).toEqual([1, 2, 3])
  })

  it('should remove an id that is already ticked', () => {
    expect(toggleId([1, 2, 3], 2)).toEqual([1, 3])
  })

  it('should return a new array (React needs it to see the change)', () => {
    const ids = [1]
    expect(toggleId(ids, 2)).not.toBe(ids)
    expect(ids).toEqual([1])
  })
})

describe('toggleAll', () => {
  it('should tick everything when nothing is ticked', () => {
    expect(toggleAll([], [1, 2, 3])).toEqual([1, 2, 3])
  })

  it('should tick everything when only some are ticked', () => {
    expect(toggleAll([2], [1, 2, 3])).toEqual([1, 2, 3])
  })

  it('should untick everything when everything is ticked', () => {
    expect(toggleAll([3, 1, 2], [1, 2, 3])).toEqual([])
  })

  it('should give an empty list when there is nothing to tick', () => {
    expect(toggleAll([], [])).toEqual([])
  })
})

describe('keepExisting', () => {
  it('should drop the ticked ids that are no longer in the list', () => {
    expect(keepExisting([1, 2, 5], [1, 2, 3])).toEqual([1, 2])
  })
})
