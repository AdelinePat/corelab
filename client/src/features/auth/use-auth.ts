import { useContext } from 'react'
import { AuthContext, type AuthContextValue } from './auth-context'

// any component can ask: who is logged in?
export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>')
  return value
}
