import { createContext } from 'react'
import type { AuthUser } from './types'

// "loading" = we don't know yet (the startup refresh is running):
// it avoids showing the login page for half a second after a reload
export type AuthStatus = 'loading' | 'authenticated' | 'anonymous'

export type AuthContextValue = {
  status: AuthStatus
  user: AuthUser | null
  login: (email: string, password: string) => Promise<AuthUser>
  changePassword: (currentPassword: string, newPassword: string) => Promise<AuthUser>
  setPassword: (token: string, newPassword: string) => Promise<AuthUser> // with the link of an email
  logout: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)
