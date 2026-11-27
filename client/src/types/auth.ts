// Shapes of the auth answers of the API (POST /api/auth/login, /refresh, /change-password).
// Kept in src/types so lib/ and every feature can use them.
export type Role = 'student' | 'admin'

// what login, refresh and change-password return in "user"
export type AuthUser = {
  id: number
  firstname: string
  lastname: string
  email: string
  role: Role
  mustChangePassword: boolean
}

// the answer of login, refresh and change-password: always the same shape
export type Session = {
  accessToken: string
  user: AuthUser
}
