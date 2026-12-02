import { apiRequest } from '@/lib/api-client'
import type { ApiResponse } from '@/types/api-helpers'
import type { AdminUser } from '@/types/admin'

export type RoleFilter = 'all' | AdminUser['role']

// GET /api/users?role=student → every user, or only one role
export function listUsers(role: RoleFilter): Promise<AdminUser[]> {
  const query = role === 'all' ? '' : `?role=${role}`
  return apiRequest<AdminUser[]>(`/api/users${query}`)
}

// what the import answers: the new users, and for each one whether its invitation email left
export type ImportResult = ApiResponse<'/api/users/import', 'post', 201>
export type Invite = ImportResult['invites'][number]

// GET /api/users?role=student&withoutClass=true → the active students that are in no class:
// the only ones a class can take (a student is in one class at most)
export function listStudentsWithoutClass(): Promise<AdminUser[]> {
  return apiRequest<AdminUser[]>('/api/users?role=student&withoutClass=true')
}

// POST /api/users/import (multipart, field "file") → 201 with the result.
// 422 with the list of problems ({ line, message }) when the file is not valid:
// then NOTHING is imported, not even the good lines.
// An email that could not be sent does NOT fail the import: it is "failed" in invites.
export function importUsers(file: File): Promise<ImportResult> {
  const formData = new FormData()
  formData.append('file', file)
  return apiRequest<ImportResult>('/api/users/import', { method: 'POST', formData })
}

// POST /api/users/:userId/resend-invite → which kind of link was sent.
// The old links of the user stop working. 502 when the email could not be sent.
export function resendInvite(userId: number): Promise<{ purpose: 'invite' | 'reset' }> {
  return apiRequest<{ purpose: 'invite' | 'reset' }>(`/api/users/${userId}/resend-invite`, { method: 'POST' })
}
