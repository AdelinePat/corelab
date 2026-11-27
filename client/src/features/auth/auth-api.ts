import { apiRequest } from '@/lib/api-client'
import type { Session } from './types'

export function login(email: string, password: string): Promise<Session> {
  return apiRequest<Session>('/api/auth/login', {
    method: 'POST',
    json: { email, password },
  })
}

export function changePassword(currentPassword: string, newPassword: string): Promise<Session> {
  return apiRequest<Session>('/api/auth/change-password', {
    method: 'POST',
    json: { currentPassword, newPassword },
  })
}

export function logout(): Promise<void> {
  return apiRequest<void>('/api/auth/logout', { method: 'POST' })
}
