import { useAuth } from '@/features/auth/use-auth'

// placeholder: the real page comes in the next step (GET /api/me/courses)
export function CourseListPage() {
  const { user } = useAuth()
  return (
    <section>
      <h1 className="text-2xl font-semibold">Welcome back, {user?.firstname}</h1>
      <p className="mt-2 text-slate-600">Your courses will be listed here.</p>
    </section>
  )
}
