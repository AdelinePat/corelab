import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { useAuth } from '@/features/auth/use-auth'
import type { AuthContextValue } from '@/features/auth/auth-context'
import type { AuthUser } from '@/features/auth/types'
import { RequireAuth, RequireRole } from './guards'

vi.mock('@/features/auth/use-auth', () => ({ useAuth: vi.fn() }))

const STUDENT: AuthUser = {
  id: 5,
  firstname: 'Alice',
  lastname: 'Smith',
  email: 'a@b.com',
  role: 'student',
  mustChangePassword: false,
}

function mockAuth(value: Partial<AuthContextValue>) {
  vi.mocked(useAuth).mockReturnValue({
    status: 'authenticated',
    user: STUDENT,
    login: vi.fn(),
    changePassword: vi.fn(),
    setPassword: vi.fn(),
    logout: vi.fn(),
    ...value,
  })
}

// a tiny app: each page just shows its name
function renderAt(path: string) {
  const router = createMemoryRouter(
    [
      { path: '/login', element: <p>login page</p> },
      {
        element: <RequireAuth />,
        children: [
          { path: '/change-password', element: <p>change password page</p> },
          { element: <RequireRole role="student" />, children: [{ path: '/courses', element: <p>courses page</p> }] },
          { element: <RequireRole role="admin" />, children: [{ path: '/admin', element: <p>admin page</p> }] },
        ],
      },
    ],
    { initialEntries: [path] },
  )
  render(<RouterProvider router={router} />)
}

describe('guards', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should show a spinner while the session is loading', () => {
    mockAuth({ status: 'loading', user: null })
    renderAt('/courses')
    expect(screen.getByRole('status')).toBeInTheDocument()
  })

  it('should send an anonymous visitor to the login page', () => {
    mockAuth({ status: 'anonymous', user: null })
    renderAt('/courses')
    expect(screen.getByText('login page')).toBeInTheDocument()
  })

  it('should trap a user who must change their password on /change-password', () => {
    mockAuth({ user: { ...STUDENT, mustChangePassword: true } })
    renderAt('/courses')
    expect(screen.getByText('change password page')).toBeInTheDocument()
  })

  it('should show the page to the right role', () => {
    mockAuth({})
    renderAt('/courses')
    expect(screen.getByText('courses page')).toBeInTheDocument()
  })

  it('should bounce a student who visits /admin back to /courses', () => {
    mockAuth({})
    renderAt('/admin')
    expect(screen.getByText('courses page')).toBeInTheDocument()
    expect(screen.queryByText('admin page')).not.toBeInTheDocument()
  })
})
