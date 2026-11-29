import { describe, it, expect } from 'vitest'
import { lessonFieldsProblem, nextPosition, sortLessons, toLessonFields } from './lesson-fields'

describe('nextPosition', () => {
  it('should give 1 for the first lesson, then the last position + 1', () => {
    expect(nextPosition([])).toBe(1)
    expect(nextPosition([{ position: 2 }, { position: 5 }, { position: 3 }])).toBe(6)
  })
})

describe('lessonFieldsProblem', () => {
  it('should accept a title and a whole position from 1', () => {
    expect(lessonFieldsProblem('Functions', '3')).toBeNull()
  })

  it.each([
    ['an empty title', '   ', '1'],
    ['a title too long', 'x'.repeat(256), '1'],
    ['a position 0', 'Functions', '0'],
    ['a decimal position', 'Functions', '1.5'],
    ['an empty position', 'Functions', ''],
  ])('should refuse %s', (_name, title, position) => {
    expect(lessonFieldsProblem(title, position)).not.toBeNull()
  })
})

describe('toLessonFields', () => {
  it('should trim the title and turn the position into a number', () => {
    expect(toLessonFields('  Functions ', '4')).toEqual({ title: 'Functions', position: 4 })
  })
})

describe('sortLessons', () => {
  it('should sort by position then id, without changing the list it gets', () => {
    const lessons = [
      { id: 3, position: 2 },
      { id: 1, position: 1 },
      { id: 2, position: 2 },
    ]
    expect(sortLessons(lessons).map((l) => l.id)).toEqual([1, 2, 3])
    expect(lessons.map((l) => l.id)).toEqual([3, 1, 2])
  })
})
