// Scores are in points: 1 point per question, part of the point when a question
// has several correct answers (so 9.5 is possible). maxScore = number of questions.
// "9.5/10" = 9.5 points out of 10. When maxScore is missing (the progress does
// not send it yet), only the score is shown.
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
