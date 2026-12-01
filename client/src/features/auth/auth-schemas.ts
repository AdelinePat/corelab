import { z } from 'zod'

// Light checks only: the server is the real authority.
// Same limits as the backend constants (EMAIL_MAX_LENGTH, PASSWORD_MAX_LENGTH).
export const loginSchema = z.object({
  email: z.string().trim().min(1, 'Enter your email').max(255).email('Enter a valid email'),
  password: z.string().min(1, 'Enter your password').max(1024),
})
export type LoginForm = z.infer<typeof loginSchema>

// The strength rules are NOT repeated here: the server answers 422 with the
// rules that are not met, and we show them.
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your temporary or current password').max(1024),
    newPassword: z.string().min(1, 'Choose a new password').max(1024),
    confirmPassword: z.string().min(1, 'Type the new password again'),
  })
  .refine((form) => form.newPassword === form.confirmPassword, {
    path: ['confirmPassword'],
    message: 'The two passwords are different',
  })
export type ChangePasswordForm = z.infer<typeof changePasswordSchema>

// the password rules, shown as a hint under the field (same as the server)
export const PASSWORD_HINTS = [
  'at least 12 characters',
  'one uppercase and one lowercase letter',
  'one digit and one special character',
]

// the page of the email link: no current password, the link proves who it is
export const setPasswordSchema = z
  .object({
    newPassword: z.string().min(1, 'Choose a password').max(1024),
    confirmPassword: z.string().min(1, 'Type the password again'),
  })
  .refine((form) => form.newPassword === form.confirmPassword, {
    path: ['confirmPassword'],
    message: 'The two passwords are different',
  })
export type SetPasswordForm = z.infer<typeof setPasswordSchema>

export const forgotPasswordSchema = z.object({
  email: z.string().trim().min(1, 'Enter your email').max(255).email('Enter a valid email'),
})
export type ForgotPasswordForm = z.infer<typeof forgotPasswordSchema>
