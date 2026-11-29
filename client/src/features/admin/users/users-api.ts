import { apiRequest } from '@/lib/api-client'
import type { AdminUser } from '@/types/admin'

export type RoleFilter = 'all' | AdminUser['role']

// GET /api/users?role=student → every user, or only one role
export function listUsers(role: RoleFilter): Promise<AdminUser[]> {
  const query = role === 'all' ? '' : `?role=${role}`
  return apiRequest<AdminUser[]>(`/api/users${query}`)
}

// POST /api/users/import (multipart, field "file") → 204.
// 422 with the list of problems ({ line, message }) when the file is not valid:
// then NOTHING is imported, not even the good lines.
export function importUsers(file: File): Promise<void> {
  const formData = new FormData()
  formData.append('file', file)
  return apiRequest<void>('/api/users/import', { method: 'POST', formData })
}
