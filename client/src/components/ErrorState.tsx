import { ApiError } from '@/lib/api-client'

// shown when a page could not load its data
export function ErrorState({ error, notFoundText }: { error: unknown; notFoundText?: string }) {
  const message =
    error instanceof ApiError
      ? error.status === 404 && notFoundText
        ? notFoundText
        : error.message
      : 'Cannot reach the server. Check your connection and try again.'
  return (
    <div role="alert" className="rounded-md border border-red-300 bg-red-50 p-4 text-sm text-red-800">
      {message}
    </div>
  )
}
