import type { McqVersion } from './mcqs-api'

// the threshold is a whole number of points, from 0 to the number of questions.
// (The server checks it at import; for a change of threshold, only here for now.)
export function thresholdProblem(value: string, maxScore: number): string | null {
  if (value.trim() === '') return 'Give a threshold.'
  const number = Number(value)
  if (!Number.isInteger(number) || number < 0) return 'The threshold is a whole number of points, from 0.'
  if (number > maxScore) return `The threshold cannot be above ${maxScore} (the number of questions).`
  return null
}

// the lines of the table: only the current versions, or every version.
// Sorted by course, then lesson, then the newest version first. A NEW array.
export function mcqLines(versions: McqVersion[], currentOnly: boolean): McqVersion[] {
  return versions
    .filter((version) => !currentOnly || version.isCurrent)
    .sort(
      (a, b) =>
        a.courseId - b.courseId || a.lessonTitle.localeCompare(b.lessonTitle) || a.lessonId - b.lessonId || b.version - a.version,
    )
}

// "4/10 points" style text for a threshold
export function thresholdText(version: Pick<McqVersion, 'passThreshold' | 'maxScore'>): string {
  return `${version.passThreshold}/${version.maxScore}`
}
