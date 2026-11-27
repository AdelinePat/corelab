import type { LessonMetadata, LessonProgress } from '@/types/student'

export type LessonStatus =
  | 'passed' // its MCQ is passed
  | 'failed' // tried, not passed yet
  | 'read' // no MCQ, and the student marked it as read
  | 'available' // can be opened now
  | 'locked' // the MCQ of the lesson before is not passed (RAM-77)
  | 'scheduled' // release date for my class not reached yet

export type LessonWithStatus = LessonMetadata & {
  status: LessonStatus
  hasExam: boolean
  progress: LessonProgress | null // null = the server sent no line for this lesson
}

// Does the lesson have an MCQ?
// - new server (mark as read merged): every lesson has a line with "hasExam"
// - old server: only the lessons WITH an exam have a line
export function lessonHasExam(progress: LessonProgress | null | undefined): boolean {
  if (!progress) return false
  return progress.hasExam ?? true
}

// a lesson counts as completed when its MCQ is passed, or when it has no MCQ and was marked as read
export function isCompleted(status: LessonStatus): boolean {
  return status === 'passed' || status === 'read'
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
    const hasExam = lessonHasExam(lessonProgress)
    const previous = index > 0 ? sorted[index - 1] : null
    const previousProgress = previous ? (progressByLesson.get(previous.id) ?? null) : null

    // the lesson before blocks this one only if it has an MCQ not passed yet
    // (a lesson without MCQ never blocks, read or not)
    const unlocked = !lessonHasExam(previousProgress) || previousProgress?.passed === true
    const released = lesson.availableFrom === null || new Date(lesson.availableFrom) <= now

    let status: LessonStatus
    if (!released) status = 'scheduled'
    else if (!unlocked) status = 'locked'
    else if (!hasExam) status = lessonProgress?.readAt ? 'read' : 'available'
    else if (lessonProgress?.passed) status = 'passed'
    else if (lessonProgress && lessonProgress.attemptCount > 0) status = 'failed'
    else status = 'available'

    return { ...lesson, status, hasExam, progress: lessonProgress }
  })
}

// can the student open the lesson?
export function canOpen(status: LessonStatus): boolean {
  return status !== 'locked' && status !== 'scheduled'
}
