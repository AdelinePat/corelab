import { describe, it, expect } from 'vitest'
import { ApiError } from '@/lib/api-client'
import { toFormError } from './error-message'

describe('toFormError', () => {
  it('should keep the message of the server', () => {
    expect(toFormError(new ApiError(409, 'This email is already used'))).toEqual({
      message: 'This email is already used',
      items: undefined,
    })
  })

  it('should turn the text details of the server into a list', () => {
    const error = new ApiError(422, 'The file is not valid', 'VALIDATION_FAILED', ['Line 2: email missing', 'Line 5: bad role'])
    expect(toFormError(error)).toEqual({
      message: 'The file is not valid',
      items: ['Line 2: email missing', 'Line 5: bad role'],
    })
  })

  it('should drop the details that are not text', () => {
    const error = new ApiError(422, 'Invalid', 'VALIDATION_FAILED', ['Line 2: email missing', { line: 3 }, 42])
    expect(toFormError(error).items).toEqual(['Line 2: email missing'])
  })

  it('should give no list when the details are not a list', () => {
    const error = new ApiError(422, 'Invalid', 'VALIDATION_FAILED', { field: 'email' })
    expect(toFormError(error).items).toBeUndefined()
  })

  it('should explain a network problem when the error does not come from the server', () => {
    expect(toFormError(new TypeError('Failed to fetch'))).toEqual({
      message: 'Cannot reach the server. Check your connection and try again.',
    })
  })
})
