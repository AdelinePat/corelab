import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from 'react-router'
import { Button } from '@/components/Button'
import { FormError } from '@/components/FormError'
import { TextField } from '@/components/TextField'
import { forgotPassword } from './auth-api'
import { forgotPasswordSchema, type ForgotPasswordForm } from './auth-schemas'
import { toFormError } from './error-message'

// /forgot-password: asks for a link by email. The answer is the same whether
// the account exists or not (the server never tells), so the page says "if".
export function ForgotPasswordPage() {
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [formError, setFormError] = useState<{ message: string; items?: string[] } | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordForm>({ resolver: zodResolver(forgotPasswordSchema) })

  async function onSubmit(form: ForgotPasswordForm) {
    setFormError(null)
    try {
      await forgotPassword(form.email)
      setSentTo(form.email)
    } catch (error) {
      setFormError(toFormError(error))
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="w-full max-w-md rounded-lg border border-slate-200 bg-white p-8 shadow-sm">
        <p className="text-lg font-bold tracking-wide text-primary">CORELAB</p>
        <h1 className="mt-6 text-2xl font-semibold">Forgot your password?</h1>

        {sentTo ? (
          <p role="status" className="mt-4 text-sm text-slate-700">
            If an account exists for <strong>{sentTo}</strong>, we sent it a link to choose a new password. The link
            works once, for 1 hour. Look in your spam folder too.
          </p>
        ) : (
          <form className="mt-6 flex flex-col gap-4" onSubmit={handleSubmit(onSubmit)} noValidate>
            <p className="text-sm text-slate-600">Type the email of your account: we send you a link.</p>
            {formError && <FormError message={formError.message} items={formError.items} />}
            <TextField
              label="Email"
              type="email"
              autoComplete="username"
              error={errors.email?.message}
              {...register('email')}
            />
            <Button type="submit" disabled={isSubmitting} className="h-11">
              {isSubmitting ? 'Sending…' : 'Send me a link'}
            </Button>
          </form>
        )}
        <Link to="/login" className="mt-6 block text-sm text-primary underline">
          Back to log in
        </Link>
      </div>
    </main>
  )
}
