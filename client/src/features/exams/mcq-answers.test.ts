import { describe, it, expect } from 'vitest'
import type { StudentExam } from '@/types/student'
import { answerRecap, buildSubmission, countAnswered, toggleChoice } from './mcq-answers'

const EXAM: StudentExam = {
  examId: 1,
  lessonId: 1,
  version: 1,
  title: 'PHP first steps',
  passThreshold: 1,
  maxScore: 2,
  questions: [
    { questionId: 10, prompt: 'Q1', choices: [{ choiceId: 1, label: 'A' }, { choiceId: 2, label: 'B' }] },
    { questionId: 20, prompt: 'Q2', choices: [{ choiceId: 3, label: 'C' }, { choiceId: 4, label: 'D' }] },
  ],
}

describe('toggleChoice', () => {
  it('should tick a choice, then untick it', () => {
    const ticked = toggleChoice({}, 10, 1)
    expect(ticked).toEqual({ 10: [1] })
    expect(toggleChoice(ticked, 10, 1)).toEqual({ 10: [] })
  })

  it('should allow several choices on the same question', () => {
    const answers = toggleChoice(toggleChoice({}, 10, 1), 10, 2)
    expect(answers[10]).toEqual([1, 2])
  })

  it('should never change the object it receives (React needs a new one)', () => {
    const before = { 10: [1] }
    toggleChoice(before, 10, 2)
    expect(before).toEqual({ 10: [1] })
  })
})

describe('countAnswered', () => {
  it('should count only the questions with at least one tick', () => {
    expect(countAnswered(EXAM, { 10: [1], 20: [] })).toBe(1)
  })
})

describe('buildSubmission', () => {
  it('should send every question, with an empty list when nothing is ticked', () => {
    expect(buildSubmission(EXAM, { 10: [2] })).toEqual([
      { questionId: 10, choiceIds: [2] },
      { questionId: 20, choiceIds: [] },
    ])
  })
})

describe('answerRecap', () => {
  it('should list every question in order, answered or not, with the number of ticks', () => {
    expect(answerRecap(EXAM, { 20: [3, 4] })).toEqual([
      { index: 0, prompt: 'Q1', answered: false, tickedCount: 0 },
      { index: 1, prompt: 'Q2', answered: true, tickedCount: 2 },
    ])
  })

  it('should count a question whose ticks were all removed as not answered', () => {
    expect(answerRecap(EXAM, { 10: [] })[0].answered).toBe(false)
  })
})
