import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { refreshSession, setAccessToken, setSessionExpiredHandler } from '@/lib/api-client'
import * as authApi from './auth-api'
import { AuthContext, type AuthContextValue, type AuthStatus } from './auth-context'
import type { AuthUser, Session } from './types'

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [user, setUser] = useState<AuthUser | null>(null)

  const startSession = useCallback((session: Session): AuthUser => {
    setAccessToken(session.accessToken)
    setUser(session.user)
    setStatus('authenticated')
    return session.user
  }, [])

  const endSession = useCallback(() => {
    setAccessToken(null)
    setUser(null)
    setStatus('anonymous')
    queryClient.clear() // otherwise the next person would see the previous user's data
  }, [queryClient])

  // after a page reload the token in memory is gone: the cookie gives a new one
  useEffect(() => {
    let cancelled = false
    refreshSession()
      .then((session) => {
        if (!cancelled) startSession(session)
      })
      .catch(() => {
        if (!cancelled) setStatus('anonymous')
      })
    return () => {
      cancelled = true
    }
  }, [startSession])

  // the api-client calls this when even the refresh fails (cookie expired)
  useEffect(() => {
    setSessionExpiredHandler(endSession)
  }, [endSession])

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      user,
      login: async (email, password) => startSession(await authApi.login(email, password)),
      changePassword: async (currentPassword, newPassword) =>
        startSession(await authApi.changePassword(currentPassword, newPassword)),
      // the link logs the user in: their new session replaces any other one in this browser
      setPassword: async (token, newPassword) => {
        queryClient.clear()
        return startSession(await authApi.setPassword(token, newPassword))
      },
      logout: async () => {
        await authApi.logout().catch(() => {}) // log out locally even if the server is unreachable
        endSession()
      },
    }),
    [status, user, startSession, endSession, queryClient],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
