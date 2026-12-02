import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from 'react-router'
import { Button } from '@/components/Button'
import { FormError } from '@/components/FormError'
import { TextField } from '@/components/TextField'
import { homeFor } from '@/app/home-for'
import { PASSWORD_HINTS, setPasswordSchema, type SetPasswordForm } from './auth-schemas'
import { toFormError } from './error-message'
import { readTokenFromHash } from './set-password-link'
import { useAuth } from './use-auth'

// /set-password#token=…: the page of the email link (invitation after the import, or reset).
// No current password: the link proves who it is. Then the user is logged in.
export function SetPasswordPage() {
  const { setPassword } = useAuth()
  const navigate = useNavigate()
  // read ONCE: the token is then taken out of the address bar (history, screenshots…)
  const [token] = useState(() => readTokenFromHash(window.location.hash))
  const [formError, setFormError] = useState<{ message: string; items?: string[] } | null>(null)

  useEffect(() => {
    if (window.location.hash) window.history.replaceState(null, '', window.location.pathname)
  }, [])

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SetPasswordForm>({ resolver: zodResolver(setPasswordSchema) })

  async function onSubmit(form: SetPasswordForm) {
    if (!token) return
    setFormError(null)
    try {
      const user = await setPassword(token, form.newPassword)
      navigate(homeFor(user.role), { replace: true })
    } catch (error) {
      setFormError(toFormError(error)) // 422: link invalid / used / expired, or password too weak (+ rules)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-lg font-bold tracking-wide text-primary">CORELAB</p>
        <h1 className="mt-6 text-2xl font-semibold">Choose your password</h1>

        {token === null ? (
          <div className="mt-4 flex flex-col gap-3 text-sm text-slate-700">
            <p role="alert">This link is not complete. Open it again from the email, or ask for a new one.</p>
            <Link to="/forgot-password" className="text-primary underline">
              Get a new link
            </Link>
          </div>
        ) : (
          <form className="mt-6 flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
            {formError && <FormError message={formError.message} items={formError.items} />}
            <TextField
              label="New password"
              type="password"
              autoComplete="new-password"
              error={errors.newPassword?.message}
              {...register('newPassword')}
            />
            <TextField
              label="Confirm the password"
              type="password"
              autoComplete="new-password"
              error={errors.confirmPassword?.message}
              {...register('confirmPassword')}
            />
            <div className="text-sm text-slate-600">
              <p className="font-medium text-slate-800">Your password needs:</p>
              <ul className="list-disc pl-5">
                {PASSWORD_HINTS.map((hint) => (
                  <li key={hint}>{hint}</li>
                ))}
              </ul>
            </div>
            <Button type="submit" disabled={isSubmitting} className="h-11">
              {isSubmitting ? 'Saving…' : 'Save and log in'}
            </Button>
            <Link to="/forgot-password" className="text-center text-sm text-primary underline">
              The link does not work? Get a new one
            </Link>
          </form>
        )}
      </div>
    </main>
  )
}
