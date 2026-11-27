import { NavLink, Outlet } from 'react-router'
import { Button } from '@/components/Button'
import { useAuth } from '@/features/auth/use-auth'

const STUDENT_LINKS = [
  { to: '/courses', label: 'My courses' },
  { to: '/grades', label: 'My grades' },
  { to: '/notifications', label: 'Notifications' },
]
const ADMIN_LINKS = [
  { to: '/admin', label: 'Dashboard' },
  { to: '/admin/users', label: 'Manage users' },
  { to: '/admin/courses', label: 'Courses' },
]

// the frame around every logged-in page: top bar + the page itself (<Outlet />)
export function AppLayout() {
  const { user, logout } = useAuth()
  const links = user?.role === 'admin' ? ADMIN_LINKS : STUDENT_LINKS

  return (
    <div className="min-h-screen">
      <header className="flex flex-wrap items-center gap-4 border-b border-slate-200 bg-white px-6 py-3">
        <span className="text-lg font-bold tracking-wide text-primary">CORELAB</span>
        <nav aria-label="Main" className="flex flex-wrap gap-1">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === '/admin'} // "My courses" stays active on a course page
              className={({ isActive }) =>
                `rounded-md px-3 py-2 text-sm font-medium ${isActive ? 'bg-primary text-white' : 'text-slate-700 hover:bg-slate-100'}`
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3 text-sm">
          <span className="text-slate-700">
            {user?.firstname} {user?.lastname}
          </span>
          <NavLink to="/change-password" className="text-slate-600 underline">
            Password
          </NavLink>
          <Button variant="secondary" onClick={() => void logout()}>
            Log out
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-6 py-8">
        <Outlet />
      </main>
    </div>
  )
}
