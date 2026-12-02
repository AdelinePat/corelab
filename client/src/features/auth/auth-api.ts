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

// POST /api/auth/set-password: the token of the email link replaces the current password.
// Answers like login (a new session). 422: link invalid/used/expired, or password too weak.
export function setPassword(token: string, newPassword: string): Promise<Session> {
  return apiRequest<Session>('/api/auth/set-password', {
    method: 'POST',
    json: { token, newPassword },
  })
}

// POST /api/auth/forgot-password → 204, account or not (the server never tells)
export function forgotPassword(email: string): Promise<void> {
  return apiRequest<void>('/api/auth/forgot-password', { method: 'POST', json: { email } })
}
