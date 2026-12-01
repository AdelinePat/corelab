import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useLocation, useNavigate } from 'react-router'
import { Button } from '@/components/Button'
import { FormError } from '@/components/FormError'
import { TextField } from '@/components/TextField'
import { homeFor } from '@/app/home-for'
import { loginSchema, type LoginForm } from './auth-schemas'
import { toFormError } from './error-message'
import { useAuth } from './use-auth'

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  // useState: the component's memory. Clicking "Show" calls setShowPassword,
  // React runs LoginPage again, and the input type changes.
  const [showPassword, setShowPassword] = useState(false)
  const [formError, setFormError] = useState<{ message: string; items?: string[] } | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({ resolver: zodResolver(loginSchema) })

  async function onSubmit(form: LoginForm) {
    setFormError(null)
    try {
      const user = await login(form.email, form.password)
      // back to the page the user wanted, else their home (the guard sends
      // a user who must change their password to /change-password)
      const from = (location.state as { from?: string } | null)?.from
      navigate(from ?? homeFor(user.role), { replace: true })
    } catch (error) {
      setFormError(toFormError(error))
    }
  }

  return (
    <main className="flex min-h-screen">
      <section className="flex flex-1 flex-col bg-white px-8 py-10 sm:px-16">
        <p className="text-lg font-bold tracking-wide text-primary">CORELAB</p>
        <div className="mx-auto mt-16 w-full max-w-sm">
          <h1 className="text-3xl font-semibold">Log in</h1>
          <p className="mt-2 text-sm text-slate-600">Use the email address your administrator registered.</p>

          <form className="mt-8 flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
            {formError && <FormError message={formError.message} items={formError.items} />}
            <TextField
              label="Email"
              type="email"
              autoComplete="username"
              error={errors.email?.message}
              {...register('email')}
            />
            <TextField
              label="Password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              error={errors.password?.message}
              addon={
                <Button
                  variant="secondary"
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </Button>
              }
              {...register('password')}
            />
            <Button type="submit" disabled={isSubmitting} className="mt-2 h-11">
              {isSubmitting ? 'Logging in…' : 'Log in'}
            </Button>
          </form>
          <p className="mt-6 text-sm text-slate-600">
            <Link to="/forgot-password" className="text-primary underline">
              Forgot your password?
            </Link>{' '}
            No account yet? Ask your administrator.
          </p>
        </div>
      </section>
      <aside className="hidden w-[40%] flex-col justify-end bg-primary p-12 text-white lg:flex">
        <p className="text-3xl font-semibold">Welcome to Corelab</p>
        <p className="mt-2 text-sky">Being a student is easy. Learning requires actual work.</p>
      </aside>
    </main>
  )
}
