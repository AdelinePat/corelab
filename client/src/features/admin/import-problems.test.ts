import { describe, it, expect } from 'vitest'
import { ApiError } from '@/lib/api-client'
import { importErrorLines } from './import-problems'

describe('importErrorLines', () => {
  it('should give one line per problem, sorted by line', () => {
    const error = new ApiError(422, 'The CSV file is invalid', 'VALIDATION_FAILED', [
      { line: 4, message: 'invalid email' },
      { line: 1, message: 'missing column: email' },
    ])
    expect(importErrorLines(error)).toEqual(['Line 1: missing column: email', 'Line 4: invalid email'])
  })

  it('should ignore details that are not problems', () => {
    const error = new ApiError(422, 'Invalid', undefined, ['a text', { line: 'x' }, null])
    expect(importErrorLines(error)).toEqual([])
  })

  it('should give nothing for an error without details or a network error', () => {
    expect(importErrorLines(new ApiError(409, 'Email already used'))).toEqual([])
    expect(importErrorLines(new TypeError('Failed to fetch'))).toEqual([])
  })
})
