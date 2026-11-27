import { Navigate, Outlet, useLocation } from 'react-router'
import { Spinner } from '@/components/Spinner'
import { useAuth } from '@/features/auth/use-auth'
import type { Role } from '@/features/auth/types'
import { homeFor } from './home-for'

// Guards only decide what to SHOW. The real security is on the server:
// every API route checks the token and the role again.

// logged in? (and password already chosen?)
export function RequireAuth() {
  const { status, user } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <Spinner />
  if (status === 'anonymous' || !user) {
    // remember where the user wanted to go, to come back after login
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  // first login: trapped on /change-password until it succeeds
  if (user.mustChangePassword && location.pathname !== '/change-password') {
    return <Navigate to="/change-password" replace />
  }
  return <Outlet />
}

// right role? a student on /admin goes back to their own home
export function RequireRole({ role }: { role: Role }) {
  const { user } = useAuth()
  if (!user) return <Navigate to="/login" replace />
  if (user.role !== role) return <Navigate to={homeFor(user.role)} replace />
  return <Outlet />
}

// the login page is for people who are not logged in
export function PublicOnly() {
  const { status, user } = useAuth()
  if (status === 'loading') return <Spinner />
  if (status === 'authenticated' && user) return <Navigate to={homeFor(user.role)} replace />
  return <Outlet />
}

// "/" → the right home
export function HomeRedirect() {
  const { user } = useAuth()
  return <Navigate to={user ? homeFor(user.role) : '/login'} replace />
}
