import { describe, it, expect } from 'vitest'
import { resendText, splitInvites } from './invites'

describe('splitInvites', () => {
  it('should count the emails that left and list the ones that failed', () => {
    const invites = [
      { userId: 1, email: 'a@example.com', status: 'sent' as const },
      { userId: 2, email: 'b@example.com', status: 'failed' as const },
      { userId: 3, email: 'c@example.com', status: 'sent' as const },
    ]
    expect(splitInvites(invites)).toEqual({ sentCount: 2, failed: [invites[1]] })
  })

  it('should give nothing for an import without users', () => {
    expect(splitInvites([])).toEqual({ sentCount: 0, failed: [] })
  })
})

describe('resendText', () => {
  it('should say how long the link works', () => {
    expect(resendText('invite')).toContain('7 days')
    expect(resendText('reset')).toContain('1 hour')
  })
})
