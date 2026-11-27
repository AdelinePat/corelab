export const MAX_SCORE = 1000

// scores and thresholds are out of 1000, like the server
export function formatScore(score: number): string {
  return `${Math.round(score)}/${MAX_SCORE}`
}

// "1 Dec 2026" (dates come from the server as ISO strings, in UTC)
export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

// "1 Dec 2026, 09:00" in the user's own time zone
export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
