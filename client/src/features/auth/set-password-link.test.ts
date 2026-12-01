import { describe, it, expect } from 'vitest'
import { readTokenFromHash } from './set-password-link'

const TOKEN = 'a1'.repeat(32)

describe('readTokenFromHash', () => {
  it('should read the token of the email link', () => {
    expect(readTokenFromHash(`#token=${TOKEN}`)).toBe(TOKEN)
  })

  it('should accept the hash without its #', () => {
    expect(readTokenFromHash(`token=${TOKEN}`)).toBe(TOKEN)
  })

  it.each([[''], ['#'], ['#token='], [`#token=${TOKEN.slice(1)}`], ['#token=ZZZ'], [`#other=${TOKEN}`]])(
    'should give null for a cut or changed link: %s',
    (hash) => {
      expect(readTokenFromHash(hash)).toBeNull()
    },
  )
})
