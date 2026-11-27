import type { LessonMetadata, LessonProgress } from '@/types/student'

export type LessonStatus =
  | 'passed' // its MCQ is passed
  | 'failed' // tried, not passed yet
  | 'available' // can be opened now
  | 'locked' // the MCQ of the lesson before is not passed (RAM-77)
  | 'scheduled' // release date for my class not reached yet

export type LessonWithStatus = LessonMetadata & {
  status: LessonStatus
  progress: LessonProgress | null // null = the lesson has no MCQ
}

// Same rules as the server (lesson-unlock.ts + release dates), only to SHOW
// the right badge. The server checks again when the lesson is opened.
// Known gap: an MCQ with a threshold of 0 unlocks the next lesson on the
// server, but the progress does not give the threshold, so we show "locked".
export function computeLessonStatuses(
  lessons: LessonMetadata[],
  progress: LessonProgress[],
  now: Date = new Date(),
): LessonWithStatus[] {
  const progressByLesson = new Map(progress.map((line) => [line.lessonId, line]))
  const sorted = [...lessons].sort((a, b) => a.position - b.position || a.id - b.id)

  return sorted.map((lesson, index) => {
    const lessonProgress = progressByLesson.get(lesson.id) ?? null
    const previous = index > 0 ? sorted[index - 1] : null
    const previousProgress = previous ? (progressByLesson.get(previous.id) ?? null) : null

    // the lesson before blocks this one only if it has an MCQ not passed yet
    const unlocked = previousProgress === null || previousProgress.passed
    const released = lesson.availableFrom === null || new Date(lesson.availableFrom) <= now

    let status: LessonStatus
    if (!released) status = 'scheduled'
    else if (!unlocked) status = 'locked'
    else if (lessonProgress?.passed) status = 'passed'
    else if (lessonProgress && lessonProgress.attemptCount > 0) status = 'failed'
    else status = 'available'

    return { ...lesson, status, progress: lessonProgress }
  })
}

// can the student open the lesson?
export function canOpen(status: LessonStatus): boolean {
  return status !== 'locked' && status !== 'scheduled'
}
