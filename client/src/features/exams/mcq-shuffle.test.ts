import { describe, it, expect } from 'vitest'
import type { StudentExam } from '@/types/student'
import { shuffle, shuffleChoices } from './mcq-shuffle'

// a "random" that always gives the same numbers, one after the other
function fixedRandom(...values: number[]) {
  let index = 0
  return () => values[index++ % values.length]
}

const EXAM: StudentExam = {
  examId: 1,
  lessonId: 1,
  version: 1,
  title: 'PHP first steps',
  passThreshold: 1,
  maxScore: 2,
  questions: [
    { questionId: 10, prompt: 'Q1', choices: [{ choiceId: 1, label: 'A' }, { choiceId: 2, label: 'B' }, { choiceId: 3, label: 'C' }] },
    { questionId: 20, prompt: 'Q2', choices: [{ choiceId: 4, label: 'D' }, { choiceId: 5, label: 'E' }] },
  ],
}

describe('shuffle', () => {
  it('should keep every item, once', () => {
    const result = shuffle([1, 2, 3, 4, 5])
    expect([...result].sort()).toEqual([1, 2, 3, 4, 5])
  })

  it('should change the order with the random numbers it gets', () => {
    // 0 every time: each item is swapped with the first one -> [2, 3, 1]
    expect(shuffle([1, 2, 3], fixedRandom(0))).toEqual([2, 3, 1])
  })

  it('should never change the array it receives (React needs a new one)', () => {
    const before = [1, 2, 3]
    shuffle(before, fixedRandom(0))
    expect(before).toEqual([1, 2, 3])
  })
})

describe('shuffleChoices', () => {
  it('should mix the choices but keep the questions in their order', () => {
    const result = shuffleChoices(EXAM, fixedRandom(0))
    expect(result.questions.map((q) => q.questionId)).toEqual([10, 20])
    expect(result.questions[0].choices.map((c) => c.choiceId)).toEqual([2, 3, 1])
  })

  it('should keep every choice of every question', () => {
    const result = shuffleChoices(EXAM)
    expect(result.questions[0].choices.map((c) => c.choiceId).sort()).toEqual([1, 2, 3])
    expect(result.questions[1].choices.map((c) => c.choiceId).sort()).toEqual([4, 5])
  })

  it('should not change the exam it receives', () => {
    shuffleChoices(EXAM, fixedRandom(0))
    expect(EXAM.questions[0].choices.map((c) => c.choiceId)).toEqual([1, 2, 3])
  })
})
