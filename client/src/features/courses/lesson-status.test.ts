import { describe, it, expect } from 'vitest'
import type { LessonMetadata, LessonProgress } from '@/types/student'
import { canOpen, computeLessonStatuses, isCompleted, lessonHasExam } from './lesson-status'

const NOW = new Date('2026-12-01T10:00:00Z')

function lesson(id: number, position: number, availableFrom: string | null = null): LessonMetadata {
  return { id, courseId: 3, title: `Lesson ${id}`, position, availableFrom }
}

function progress(lessonId: number, passed: boolean, attemptCount: number): LessonProgress {
  return { lessonId, title: '', position: 0, passed, attemptCount, bestScore: null, bestMaxScore: null, latestAttempt: null }
}

// a lesson without MCQ, as the server sends it once "mark as read" is merged
function noExam(lessonId: number, readAt: string | null = null): LessonProgress {
  return { ...progress(lessonId, false, 0), hasExam: false, readAt }
}

describe('computeLessonStatuses', () => {
  it('should sort the lessons by position', () => {
    const result = computeLessonStatuses([lesson(2, 2), lesson(1, 1)], [], NOW)
    expect(result.map((l) => l.id)).toEqual([1, 2])
  })

  it('should make the first lesson available', () => {
    const [first] = computeLessonStatuses([lesson(1, 1)], [progress(1, false, 0)], NOW)
    expect(first.status).toBe('available')
  })

  it('should mark a passed MCQ as passed and a tried one as failed', () => {
    const result = computeLessonStatuses(
      [lesson(1, 1), lesson(2, 2)],
      [progress(1, true, 2), progress(2, false, 1)],
      NOW,
    )
    expect(result.map((l) => l.status)).toEqual(['passed', 'failed'])
  })

  it('should lock a lesson while the MCQ of the lesson before is not passed', () => {
    const result = computeLessonStatuses([lesson(1, 1), lesson(2, 2)], [progress(1, false, 1)], NOW)
    expect(result[1].status).toBe('locked')
  })

  it('should not lock a lesson when the lesson before has no MCQ', () => {
    const result = computeLessonStatuses([lesson(1, 1), lesson(2, 2)], [], NOW)
    expect(result[1].status).toBe('available')
    expect(result[1].progress).toBeNull()
  })

  it('should show a lesson without MCQ as available, then read once marked', () => {
    const result = computeLessonStatuses(
      [lesson(1, 1), lesson(2, 2)],
      [noExam(1), noExam(2, '2026-11-30T09:00:00Z')],
      NOW,
    )
    expect(result.map((l) => [l.status, l.hasExam])).toEqual([
      ['available', false],
      ['read', false],
    ])
  })

  it('should not lock the next lesson when a lesson without MCQ is not read', () => {
    const result = computeLessonStatuses([lesson(1, 1), lesson(2, 2)], [noExam(1)], NOW)
    expect(result[1].status).toBe('available')
  })

  it('should show a lesson whose release date is not reached as scheduled', () => {
    const [first] = computeLessonStatuses([lesson(1, 1, '2026-12-05T09:00:00Z')], [], NOW)
    expect(first.status).toBe('scheduled')
  })

  it('should open a lesson whose release date is reached', () => {
    const [first] = computeLessonStatuses([lesson(1, 1, '2026-11-30T09:00:00Z')], [], NOW)
    expect(first.status).toBe('available')
  })
})

describe('lessonHasExam', () => {
  it('should say no when the server sent no line (old server) or hasExam false (new server)', () => {
    expect(lessonHasExam(null)).toBe(false)
    expect(lessonHasExam(noExam(1))).toBe(false)
  })

  it('should say yes for a line without hasExam (old server) or with hasExam true', () => {
    expect(lessonHasExam(progress(1, false, 0))).toBe(true)
    expect(lessonHasExam({ ...progress(1, false, 0), hasExam: true })).toBe(true)
  })
})

describe('isCompleted', () => {
  it.each([
    ['passed', true],
    ['read', true],
    ['failed', false],
    ['available', false],
  ] as const)('%s → %s', (status, expected) => {
    expect(isCompleted(status)).toBe(expected)
  })
})

describe('canOpen', () => {
  it.each([
    ['passed', true],
    ['read', true],
    ['failed', true],
    ['available', true],
    ['locked', false],
    ['scheduled', false],
  ] as const)('%s → %s', (status, expected) => {
    expect(canOpen(status)).toBe(expected)
  })
})
