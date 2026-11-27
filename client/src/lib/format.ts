// Scores = number of correct answers: 1 per correct choice of the MCQ, so the
// total (maxScore) changes from one MCQ to another. "9/11" = 9 correct answers out of 11.
// maxScore can be missing while the server does not send it yet: then only the score.
export function formatPoints(score: number, maxScore: number | null | undefined): string {
  return maxScore == null ? String(score) : `${score}/${maxScore}`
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
