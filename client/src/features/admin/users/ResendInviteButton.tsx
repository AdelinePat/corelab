import { Button } from '@/components/Button'
import { toFormError } from '@/features/auth/error-message'
import { resendText } from './invites'
import { useResendInvite } from './use-users'

// "Send a new link": an invitation if the user never chose a password, a reset otherwise.
// The answer stays next to the button: sent, or why not.
export function ResendInviteButton({ userId, label = 'Send a new link' }: { userId: number; label?: string }) {
  const resend = useResendInvite()

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <Button variant="secondary" className="px-2 py-1" disabled={resend.isPending} onClick={() => resend.mutate(userId)}>
        {resend.isPending ? 'Sending…' : label}
      </Button>
      {resend.isSuccess && (
        <span role="status" className="text-xs text-emerald-800">
          {resendText(resend.data.purpose)}
        </span>
      )}
      {resend.isError && (
        <span role="alert" className="text-xs text-red-700">
          {toFormError(resend.error).message}
        </span>
      )}
    </span>
  )
}
