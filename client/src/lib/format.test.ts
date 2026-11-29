import { describe, it, expect } from 'vitest'
import { formatDate, formatDateTime, formatPoints } from './format'

describe('formatPoints', () => {
  it('should show "score/max" when the max is known', () => {
    expect(formatPoints(9.5, 10)).toBe('9.5/10')
  })

  it('should show only the score when the max is missing (null or undefined)', () => {
    expect(formatPoints(9.5, null)).toBe('9.5')
    expect(formatPoints(9.5, undefined)).toBe('9.5')
  })

  it('should keep a score of 0 (0 is a real score, not "missing")', () => {
    expect(formatPoints(0, 5)).toBe('0/5')
  })
})

describe('formatDate', () => {
  it('should show day, short month and year', () => {
    // 10:00 UTC: the same day in every time zone of the students
    expect(formatDate('2026-12-01T10:00:00.000Z')).toBe('1 Dec 2026')
  })
})

describe('formatDateTime', () => {
  it('should show the date and a time with hours and minutes', () => {
    const text = formatDateTime('2026-12-01T10:00:00.000Z')
    expect(text).toContain('1 Dec 2026')
    expect(text).toMatch(/\d{2}:\d{2}/) // the hour depends on the time zone of the machine
  })
})
