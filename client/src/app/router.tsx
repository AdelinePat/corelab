import { createBrowserRouter } from 'react-router'
import { ChangePasswordPage } from '@/features/auth/ChangePasswordPage'
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage'
import { SetPasswordPage } from '@/features/auth/SetPasswordPage'
import { LoginPage } from '@/features/auth/LoginPage'
import { CourseListPage } from '@/features/courses/CourseListPage'
import { CoursePage } from '@/features/courses/CoursePage'
import { LessonPage } from '@/features/lessons/LessonPage'
import { McqPage } from '@/features/exams/McqPage'
import { McqResultPage } from '@/features/exams/McqResultPage'
import { GradesPage } from '@/features/grades/GradesPage'
import { NotificationsPage } from '@/features/notifications/NotificationsPage'
import { AdminDashboardPage } from '@/features/admin/dashboard/AdminDashboardPage'
import { UsersPage } from '@/features/admin/users/UsersPage'
import { ClassListPage } from '@/features/admin/classes/ClassListPage'
import { ClassPage } from '@/features/admin/classes/ClassPage'
import { CoursesPage } from '@/features/admin/courses/CoursesPage'
import { CourseAdminPage } from '@/features/admin/courses/CourseAdminPage'
import { LessonAdminPage } from '@/features/admin/lessons/LessonAdminPage'
import { McqsPage } from '@/features/admin/mcqs/McqsPage'
import { ClassProgressPage } from '@/features/admin/progress/ClassProgressPage'
import { StudentProgressPage } from '@/features/admin/progress/StudentProgressPage'
import { AttemptDetailPage } from '@/features/exam-history/AttemptDetailPage'
import { AppLayout } from './layouts/AppLayout'
import { HomeRedirect, PublicOnly, RequireAuth, RequireRole } from './guards'
import { NotFoundPage } from './NotFoundPage'

// The client decides which screen goes with which URL.
// The server only knows the /api/... routes.
export const router = createBrowserRouter([
  {
    element: <PublicOnly />,
    children: [
      { path: '/login', element: <LoginPage /> },
      { path: '/forgot-password', element: <ForgotPasswordPage /> },
    ],
  },
  // the email link: open to everybody, logged in or not (it starts its own session)
  { path: '/set-password', element: <SetPasswordPage /> },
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
            children: [
              { path: '/courses', element: <CourseListPage /> },
              { path: '/courses/:courseId', element: <CoursePage /> },
              { path: '/courses/:courseId/lessons/:lessonId', element: <LessonPage /> },
              { path: '/courses/:courseId/lessons/:lessonId/mcq', element: <McqPage /> },
              { path: '/courses/:courseId/lessons/:lessonId/mcq/result', element: <McqResultPage /> },
              { path: '/grades', element: <GradesPage /> },
              { path: '/notifications', element: <NotificationsPage /> },
            ],
          },
          {
            element: <RequireRole role="admin" />,
            children: [
              { path: '/admin', element: <AdminDashboardPage /> },
              { path: '/admin/users', element: <UsersPage /> },
              { path: '/admin/classes', element: <ClassListPage /> },
              { path: '/admin/classes/:classId', element: <ClassPage /> },
              { path: '/admin/courses', element: <CoursesPage /> },
              { path: '/admin/courses/:courseId', element: <CourseAdminPage /> },
              { path: '/admin/courses/:courseId/lessons/:lessonId', element: <LessonAdminPage /> },
              { path: '/admin/mcqs', element: <McqsPage /> },
              { path: '/admin/progress', element: <ClassProgressPage /> },
              { path: '/admin/students/:userId', element: <StudentProgressPage /> },
              { path: '/admin/attempts/:attemptId', element: <AttemptDetailPage /> },
            ],
          },
        ],
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
])
