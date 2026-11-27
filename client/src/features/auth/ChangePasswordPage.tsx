import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate } from 'react-router'
import { Button } from '@/components/Button'
import { FormError } from '@/components/FormError'
import { TextField } from '@/components/TextField'
import { homeFor } from '@/app/home-for'
import { changePasswordSchema, PASSWORD_HINTS, type ChangePasswordForm } from './auth-schemas'
import { toFormError } from './error-message'
import { useAuth } from './use-auth'

export function ChangePasswordPage() {
  const { user, changePassword, logout } = useAuth()
  const navigate = useNavigate()
  const [formError, setFormError] = useState<{ message: string; items?: string[] } | null>(null)
  const firstTime = user?.mustChangePassword ?? false

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordForm>({ resolver: zodResolver(changePasswordSchema) })

  async function onSubmit(form: ChangePasswordForm) {
    setFormError(null)
    try {
      // the answer is a new session where mustChangePassword is false:
      // the guard stops redirecting here by itself
      const updated = await changePassword(form.currentPassword, form.newPassword)
      navigate(homeFor(updated.role), { replace: true })
    } catch (error) {
      setFormError(toFormError(error)) // 422: wrong current password, too weak (+ rules), same as before
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-lg font-bold tracking-wide text-primary">CORELAB</p>
        <h1 className="mt-6 text-2xl font-semibold">{firstTime ? 'Choose your password' : 'Change your password'}</h1>
        {firstTime && (
          <p className="mt-2 text-sm text-slate-600">
            Your administrator created your account with a temporary password. Choose your own to continue.
          </p>
        )}

        <form className="mt-6 flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
          {formError && <FormError message={formError.message} items={formError.items} />}
          <TextField
            label={firstTime ? 'Temporary password' : 'Current password'}
            type="password"
            autoComplete="current-password"
            error={errors.currentPassword?.message}
            {...register('currentPassword')}
          />
          <TextField
            label="New password"
            type="password"
            autoComplete="new-password"
            error={errors.newPassword?.message}
            {...register('newPassword')}
          />
          <TextField
            label="Confirm new password"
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
            {isSubmitting ? 'Saving…' : 'Save and continue'}
          </Button>
          <Button variant="secondary" onClick={() => void logout()}>
            Log out
          </Button>
        </form>
      </div>
    </main>
  )
}
