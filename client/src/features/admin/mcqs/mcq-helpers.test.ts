import { describe, it, expect } from 'vitest'
import type { McqVersion } from './mcqs-api'
import { mcqLines, thresholdProblem, thresholdText } from './mcq-helpers'

function version(examId: number, fields: Partial<McqVersion>): McqVersion {
  return {
    examId,
    lessonId: 1,
    version: 1,
    title: 'MCQ',
    passThreshold: 2,
    maxScore: 3,
    courseId: 1,
    lessonTitle: 'What is PHP?',
    questionCount: 3,
    isCurrent: true,
    createdAt: '2026-11-29T08:00:00.000Z',
    ...fields,
  }
}

describe('thresholdProblem', () => {
  it('should accept 0 up to the number of questions', () => {
    expect(thresholdProblem('0', 10)).toBeNull()
    expect(thresholdProblem('10', 10)).toBeNull()
  })

  it.each([
    ['an empty value', ''],
    ['a negative number', '-1'],
    ['a decimal', '2.5'],
    ['more than the questions', '11'],
  ])('should refuse %s', (_name, value) => {
    expect(thresholdProblem(value, 10)).not.toBeNull()
  })
})

describe('mcqLines', () => {
  const versions = [
    version(1, { lessonId: 1, version: 1, isCurrent: false }),
    version(2, { lessonId: 1, version: 2 }),
    version(3, { lessonId: 2, lessonTitle: 'Arrays', courseId: 1 }),
    version(4, { courseId: 2, lessonId: 5, lessonTitle: 'Images' }),
  ]

  it('should keep only the current versions when asked', () => {
    expect(mcqLines(versions, true).map((v) => v.examId)).toEqual([3, 2, 4])
  })

  it('should show every version, the newest first for a lesson', () => {
    expect(mcqLines(versions, false).map((v) => v.examId)).toEqual([3, 2, 1, 4])
  })
})

describe('thresholdText', () => {
  it('should show the threshold out of the number of questions', () => {
    expect(thresholdText({ passThreshold: 7, maxScore: 10 })).toBe('7/10')
  })
})
