import { describe, it, expect } from 'vitest'
import { countAttempts, questionOutcome, questionPoints } from './attempt-result'

const right = (selected: boolean) => ({ isCorrect: true, selected })
const wrong = (selected: boolean) => ({ isCorrect: false, selected })

describe('questionPoints (same rule as the server)', () => {
  it('should give 1 point when every right choice is ticked and no wrong one', () => {
    expect(questionPoints([right(true), right(true), wrong(false)])).toBe(1)
  })

  it('should give partial points when only some right choices are ticked', () => {
    expect(questionPoints([right(true), right(false), wrong(false)])).toBe(0.5)
  })

  it('should give 0 as soon as a wrong choice is ticked, even with right ones', () => {
    expect(questionPoints([right(true), wrong(true)])).toBe(0)
  })

  it('should give 0 when nothing is ticked', () => {
    expect(questionPoints([right(false), wrong(false)])).toBe(0)
  })
})

describe('questionOutcome', () => {
  it.each([
    ['right', [right(true), wrong(false)]],
    ['partial', [right(true), right(false), wrong(false)]],
    ['wrong', [right(false), wrong(true)]],
  ])('should say %s', (outcome, choices) => {
    expect(questionOutcome(choices)).toBe(outcome)
  })
})

describe('countAttempts', () => {
  it('should count the attempts of every lesson of every course', () => {
    const history = {
      courses: [
        { lessons: [{ attempts: [1, 2] }, { attempts: [3] }] },
        { lessons: [{ attempts: [4] }] },
      ],
    }
    expect(countAttempts(history)).toBe(4)
  })

  it('should give 0 for an empty history', () => {
    expect(countAttempts({ courses: [] })).toBe(0)
  })
})
