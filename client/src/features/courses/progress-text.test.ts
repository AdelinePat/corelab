import { describe, it, expect } from 'vitest'
import { completionText, computeCompletion } from './progress-text'

describe('computeCompletion', () => {
  it('should count a lesson without MCQ that is not read yet: 0 of 1', () => {
    // Adeline's case: one lesson, no exam yet -> 0 of 1, not 0 of 0
    expect(computeCompletion([{ status: 'available' }])).toEqual({ completed: 0, total: 1, percent: 0 })
  })

  it('should count passed MCQs and read lessons as completed', () => {
    const lessons = [{ status: 'passed' }, { status: 'read' }, { status: 'failed' }, { status: 'locked' }] as const
    expect(computeCompletion([...lessons])).toEqual({ completed: 2, total: 4, percent: 50 })
  })

  it('should give 0 % for a course without lesson', () => {
    expect(computeCompletion([])).toEqual({ completed: 0, total: 0, percent: 0 })
  })
})

describe('completionText', () => {
  it('should give the percent and the count of completed lessons', () => {
    expect(completionText({ completed: 1, total: 3, percent: 33 })).toBe('33 % · 1 of 3 lessons completed')
  })

  it('should use the singular for one lesson', () => {
    expect(completionText({ completed: 0, total: 1, percent: 0 })).toBe('0 % · 0 of 1 lesson completed')
  })

  it('should say when the course has no lesson', () => {
    expect(completionText({ completed: 0, total: 0, percent: 0 })).toBe('No lesson in this course yet')
  })
})
