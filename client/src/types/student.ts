// Shapes of the student API answers. They come from the server's OpenAPI
// document (generated api.ts, "npm run api:types"): when a route schema
// changes on the server, generate again and TypeScript shows what to fix.
import type { ApiRequestBody, ApiResponse } from './api-helpers'

// GET /api/me/courses
export type Course = ApiResponse<'/api/me/courses', 'get'>[number]

// GET /api/me/courses/:courseId → the course and ALL its lessons, released or not
export type StudentCourse = ApiResponse<'/api/me/courses/{courseId}', 'get'>
export type LessonMetadata = StudentCourse['lessons'][number] // availableFrom: ISO date, null = no release date

// GET /api/me/progress → one line per course
export type CourseProgressSummary = ApiResponse<'/api/me/progress', 'get'>[number]

// GET /api/me/courses/:courseId/progress
type ApiCourseProgress = ApiResponse<'/api/me/courses/{courseId}/progress', 'get'>
type ApiLessonProgress = ApiCourseProgress['lessons'][number]

// Fields the front is ready for but the server does not send yet (asked to Adeline).
// They are optional: the pages work without them. Once the server sends them,
// they appear in api.ts and these lines can be removed.
type NotSentYet = {
  hasExam?: boolean // false = no MCQ: the student marks the lesson as read
  readAt?: string | null // when the student marked it as read
  maxScore?: number // points of the MCQ, to show "5.5/10" instead of "5.5"
}

export type LessonProgress = ApiLessonProgress & NotSentYet
export type LatestAttempt = NonNullable<LessonProgress['latestAttempt']>
export type CourseProgress = Omit<ApiCourseProgress, 'lessons'> & { lessons: LessonProgress[] }

// GET /api/me/lessons/:lessonId/exam → the current MCQ, without the correct answers.
// maxScore = number of questions (1 point each), passThreshold in points
export type StudentExam = ApiResponse<'/api/me/lessons/{lessonId}/exam', 'get'>

// POST /api/me/exams/:examId/submit
export type SubmittedAnswer = ApiRequestBody<'/api/me/exams/{examId}/submit', 'post'>['answers'][number]
export type ExamResult = ApiResponse<'/api/me/exams/{examId}/submit', 'post', 201>
