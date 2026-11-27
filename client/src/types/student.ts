// Shapes of the student API answers (checked against /api/docs/json)

export type Course = {
  id: number
  title: string
  description: string | null
}

// GET /api/me/courses/:courseId → the course and ALL its lessons, released or not
export type LessonMetadata = {
  id: number
  courseId: number
  title: string
  position: number
  availableFrom: string | null // ISO date; null = no release date for my class
}

export type StudentCourse = Course & { lessons: LessonMetadata[] }

// GET /api/me/progress → one line per course
export type CourseProgressSummary = {
  courseId: number
  title: string
  passed: number
  total: number // lessons that HAVE an exam (a lesson without exam is not counted)
  percent: number | null // null when total = 0
}

export type LatestAttempt = {
  score: number // out of 1000
  passed: boolean
  submittedAt: string
}

// GET /api/me/courses/:courseId/progress → only the lessons that have an exam
export type LessonProgress = {
  lessonId: number
  title: string
  position: number
  passed: boolean // passed at least once, any version of the exam
  attemptCount: number
  bestScore: number | null
  latestAttempt: LatestAttempt | null
}

export type CourseProgress = CourseProgressSummary & { lessons: LessonProgress[] }

// GET /api/me/lessons/:lessonId/exam → the current exam, without the correct answers
export type StudentExam = {
  examId: number
  lessonId: number
  version: number
  title: string
  passThreshold: number // out of 1000
  questions: {
    questionId: number
    prompt: string
    choices: { choiceId: number; label: string }[]
  }[]
}
