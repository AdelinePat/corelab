import type { Role } from '@/features/auth/types'

// where each role lands after login
export function homeFor(role: Role): string {
  return role === 'admin' ? '/admin' : '/courses'
}
