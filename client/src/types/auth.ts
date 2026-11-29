// Shapes of the auth answers of the API (POST /api/auth/login, /refresh, /change-password).
// They come from the server's OpenAPI document (generated api.ts): no hand-written copy.
import type { ApiResponse } from './api-helpers'

// the answer of login, refresh and change-password: always the same shape
export type Session = ApiResponse<'/api/auth/login', 'post'>

// what login, refresh and change-password return in "user"
export type AuthUser = Session['user']

export type Role = AuthUser['role'] // 'student' | 'admin'
