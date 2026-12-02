import type { Invite } from './users-api'

// the import result, for the admin: how many emails left, and who did not get theirs
export function splitInvites(invites: Invite[]): { sentCount: number; failed: Invite[] } {
  const failed = invites.filter((invite) => invite.status === 'failed')
  return { sentCount: invites.length - failed.length, failed }
}

// the line under the resend button
export function resendText(purpose: 'invite' | 'reset'): string {
  return purpose === 'invite'
    ? 'Invitation sent: the link works for 7 days.'
    : 'Reset link sent: it works for 1 hour.'
}
