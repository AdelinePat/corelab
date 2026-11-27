import { ApiError } from '@/lib/api-client'

// turn any error into what we show above a form
export function toFormError(error: unknown): { message: string; items?: string[] } {
  if (error instanceof ApiError) {
    const items = Array.isArray(error.details)
      ? error.details.filter((item): item is string => typeof item === 'string')
      : undefined
    return { message: error.message, items }
  }
  return { message: 'Cannot reach the server. Check your connection and try again.' }
}
