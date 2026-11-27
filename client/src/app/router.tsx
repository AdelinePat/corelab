import { createBrowserRouter } from 'react-router'
import { ChangePasswordPage } from '@/features/auth/ChangePasswordPage'
import { LoginPage } from '@/features/auth/LoginPage'
import { CourseListPage } from '@/features/courses/CourseListPage'
import { AdminHomePage } from '@/features/admin/AdminHomePage'
import { AppLayout } from './layouts/AppLayout'
import { HomeRedirect, PublicOnly, RequireAuth, RequireRole } from './guards'
import { NotFoundPage } from './NotFoundPage'

// The client decides which screen goes with which URL.
// The server only knows the /api/... routes.
export const router = createBrowserRouter([
  {
    element: <PublicOnly />,
    children: [{ path: '/login', element: <LoginPage /> }],
  },
  {
    element: <RequireAuth />, // everything below needs a logged-in user
    children: [
      { path: '/', element: <HomeRedirect /> },
      { path: '/change-password', element: <ChangePasswordPage /> },
      {
        element: <AppLayout />,
        children: [
          {
            element: <RequireRole role="student" />,
            children: [{ path: '/courses', element: <CourseListPage /> }],
          },
          {
            element: <RequireRole role="admin" />,
            children: [{ path: '/admin', element: <AdminHomePage /> }],
          },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
])
