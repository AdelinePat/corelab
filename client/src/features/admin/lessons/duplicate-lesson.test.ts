import { describe, it, expect } from 'vitest'
import type { AdminCourse } from '../classes/classes-api'
import { copyPagePath, courseOptions } from './duplicate-lesson'

const COURSES = [
  { id: 1, title: 'PHP basics' },
  { id: 2, title: 'Git essentials' },
  { id: 3, title: 'Docker' },
] as AdminCourse[]

describe('courseOptions', () => {
  it('should put the current course first, then the others by title', () => {
    expect(courseOptions(COURSES, 1)).toEqual([
      { id: 1, label: 'PHP basics (this course)' },
      { id: 3, label: 'Docker' },
      { id: 2, label: 'Git essentials' },
    ])
  })

  it('should list every course when the current one is not in the list (archived)', () => {
    expect(courseOptions(COURSES, 99).map((option) => option.id)).toEqual([3, 2, 1])
  })

  it('should give an empty list when there is no course', () => {
    expect(courseOptions([], 1)).toEqual([])
  })
})

describe('copyPagePath', () => {
  it('should point to the admin page of the copy, in its own course', () => {
    expect(copyPagePath({ id: 50, courseId: 3 })).toBe('/admin/courses/3/lessons/50')
  })
})
