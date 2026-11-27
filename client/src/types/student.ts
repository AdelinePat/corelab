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
  score: number // points (1 per correct choice)
  maxScore: number // total points of the MCQ version this attempt was on
  passed: boolean
  submittedAt: string
}

// GET /api/me/courses/:courseId/progress → one line per lesson
// hasExam / readAt come with Adeline's "mark as read" back-end. Until it is
// merged they are missing and the server only sends the lessons that have an
// exam: lesson-status.ts handles both.
export type LessonProgress = {
  lessonId: number
  title: string
  position: number
  hasExam?: boolean // false = nothing to pass: the student marks the lesson as read
  readAt?: string | null // when the student marked it as read (lessons without exam)
  passed: boolean // passed at least once, any version of the exam
  attemptCount: number
  bestScore: number | null
  bestMaxScore: number | null // total points of the MCQ version of the best score
  latestAttempt: LatestAttempt | null
}

export type CourseProgress = CourseProgressSummary & { lessons: LessonProgress[] }

// GET /api/me/lessons/:lessonId/exam → the current exam, without the correct answers
export type StudentExam = {
  examId: number
  lessonId: number
  version: number
  title: string
  passThreshold: number // in points: passed when score >= passThreshold
  maxScore: number // total points = number of correct choices
  questions: {
    questionId: number
    prompt: string
    choices: { choiceId: number; label: string }[]
  }[]
}

// POST /api/me/exams/:examId/submit → 201
export type SubmittedAnswer = { questionId: number; choiceIds: number[] }

export type ExamResult = {
  attemptId: number
  examId: number
  score: number // points of the student
  maxScore: number // total points of the MCQ
  passThreshold: number
  passed: boolean
}
