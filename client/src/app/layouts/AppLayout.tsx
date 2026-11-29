import { NavLink, Outlet } from 'react-router'
import { Button } from '@/components/Button'
import { useAuth } from '@/features/auth/use-auth'
import { NotificationsProvider } from '@/features/notifications/NotificationsProvider'
import { useNotifications } from '@/features/notifications/notifications-context'
import { Toaster } from '@/features/notifications/Toaster'

const STUDENT_LINKS = [
  { to: '/courses', label: 'My courses' },
  { to: '/grades', label: 'My grades' },
]
const ADMIN_LINKS = [
  { to: '/admin', label: 'Dashboard' },
  { to: '/admin/users', label: 'Manage users' },
  { to: '/admin/classes', label: 'Classes' },
  { to: '/admin/courses', label: 'Courses' },
  { to: '/admin/mcqs', label: 'MCQs' },
  { to: '/admin/progress', label: 'Progress' },
]

function linkClass({ isActive }: { isActive: boolean }) {
  return `rounded-md px-3 py-2 text-sm font-medium ${isActive ? 'bg-primary text-white' : 'text-slate-700 hover:bg-slate-100'}`
}

function Shell() {
  const { user, logout } = useAuth()
  const { unreadCount, markAllRead } = useNotifications()
  const isStudent = user?.role === 'student'
  const links = isStudent ? STUDENT_LINKS : ADMIN_LINKS

  return (
    <div className="min-h-screen">
      <header className="flex flex-wrap items-center gap-4 border-b border-slate-200 bg-white px-6 py-3">
        <span className="text-lg font-bold tracking-wide text-primary">CORELAB</span>
        <nav aria-label="Main" className="flex flex-wrap gap-1">
          {links.map((link) => (
            <NavLink key={link.to} to={link.to} end={link.to === '/admin'} className={linkClass}>
              {link.label}
            </NavLink>
          ))}
          {isStudent && (
            // opening the page marks the notifications as read
            <NavLink to="/notifications" className={linkClass} onClick={markAllRead}>
              Notifications
              {unreadCount > 0 && (
                <span className="ml-2 rounded-full bg-tangerine px-2 py-0.5 text-xs font-semibold text-slate-900">
                  {unreadCount}
                  <span className="sr-only"> unread</span>
                </span>
              )}
            </NavLink>
          )}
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
      <Toaster />
    </div>
  )
}

// the frame around every logged-in page. Notifications are for students only
// (the server refuses an admin token on the WebSocket).
export function AppLayout() {
  const { user } = useAuth()
  return (
    <NotificationsProvider enabled={user?.role === 'student'}>
      <Shell />
    </NotificationsProvider>
  )
}
