import { describe, it, expect } from 'vitest'
import { ApiError } from '@/lib/api-client'
import { findLesson, hasNoMcq } from './lesson-page'

const LESSONS = [
  { id: 4, courseId: 1, title: 'Variables', position: 1 },
  { id: 7, courseId: 1, title: 'Loops', position: 2 },
]

describe('findLesson', () => {
  it('should find the lesson by its id', () => {
    expect(findLesson(LESSONS, 7)?.title).toBe('Loops')
  })

  it('should give undefined for a lesson that is not in the course', () => {
    expect(findLesson(LESSONS, 99)).toBeUndefined()
  })
})

describe('hasNoMcq', () => {
  it('should be true for a 404 from the server', () => {
    expect(hasNoMcq(new ApiError(404, 'No exam for this lesson'))).toBe(true)
  })

  it('should be false for another server error', () => {
    expect(hasNoMcq(new ApiError(500, 'Boom'))).toBe(false)
  })

  it('should be false for an error that does not come from the server', () => {
    expect(hasNoMcq(new Error('Network down'))).toBe(false)
  })
})
