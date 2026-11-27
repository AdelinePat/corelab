import { describe, it, expect } from 'vitest'
import { changePasswordSchema, loginSchema } from './auth-schemas'

describe('loginSchema', () => {
  it('should accept a valid email and password', () => {
    expect(loginSchema.safeParse({ email: 'a@b.com', password: 'x' }).success).toBe(true)
  })

  it.each([
    ['an empty email', { email: '', password: 'x' }],
    ['a badly formed email', { email: 'not-an-email', password: 'x' }],
    ['an empty password', { email: 'a@b.com', password: '' }],
  ])('should refuse %s', (_name, form) => {
    expect(loginSchema.safeParse(form).success).toBe(false)
  })
})

describe('changePasswordSchema', () => {
  const VALID = { currentPassword: 'Asmith-2000-01-01', newPassword: 'NewPassword-2026!', confirmPassword: 'NewPassword-2026!' }

  it('should accept matching passwords', () => {
    expect(changePasswordSchema.safeParse(VALID).success).toBe(true)
  })

  it('should refuse a confirmation that differs, on the confirm field', () => {
    const result = changePasswordSchema.safeParse({ ...VALID, confirmPassword: 'Other-2026!' })
    expect(result.success).toBe(false)
    expect(result.error?.issues[0].path).toEqual(['confirmPassword'])
  })
})
