import { Link, Navigate, useLocation, useParams } from 'react-router'
import { useMyCourse } from '@/features/courses/use-courses'
import type { ExamResult } from '@/types/student'

type ResultState = { result: ExamResult; examTitle: string } | null

// the result comes from the MCQ page (navigation state). After a reload it is
// gone: we go back to the course, where the progress shows the best score.
export function McqResultPage() {
  const params = useParams()
  const courseId = Number(params.courseId)
  const lessonId = Number(params.lessonId)
  const state = useLocation().state as ResultState
  const course = useMyCourse(courseId)

  if (!state) return <Navigate to={`/courses/${courseId}`} replace />
  const { result, examTitle } = state

  // the next lesson of the course (by position), if there is one
  const lessons = [...(course.data?.lessons ?? [])].sort((a, b) => a.position - b.position)
  const index = lessons.findIndex((lesson) => lesson.id === lessonId)
  const nextLesson = index >= 0 ? lessons[index + 1] : undefined
  const nextIsReleased = nextLesson && (!nextLesson.availableFrom || new Date(nextLesson.availableFrom) <= new Date())

  return (
    <section className="mx-auto flex max-w-xl flex-col items-center gap-4 rounded-lg border border-slate-200 bg-white p-8 text-center">
      {result.passed ? (
        <>
          {/* RAM-21: a small celebration (no animation for people who turned motion off) */}
          <span aria-hidden="true" className="rounded-full bg-jade/15 px-4 py-1 text-sm font-semibold text-emerald-900 motion-safe:animate-bounce">
            ★ Step passed ★
          </span>
          <h1 className="text-2xl font-semibold">Well done!</h1>
        </>
      ) : (
        <h1 className="text-2xl font-semibold">Not quite yet</h1>
      )}

      <p className="text-5xl font-bold">
        {result.score}
        <span className="text-2xl font-medium text-slate-500">/{result.maxScore}</span>
      </p>
      <p className="-mt-3 text-sm text-slate-600">correct answers</p>
      <p className="text-slate-600">
        {result.passed
          ? `Threshold: ${result.passThreshold} correct answers · You passed ${examTitle}.`
          : `You need ${result.passThreshold} correct answers to unlock the next lesson.`}
      </p>

      {result.passed && nextLesson && (
        <p className="rounded-md border border-jade bg-jade/10 px-3 py-2 text-sm">
          {nextIsReleased ? `"${nextLesson.title}" is now unlocked.` : `"${nextLesson.title}" will open on its release date.`}
        </p>
      )}

      <div className="mt-2 flex flex-wrap justify-center gap-3">
        {result.passed ? (
          <>
            <Link to={`/courses/${courseId}`} className="rounded-md border border-slate-400 px-4 py-2.5 text-sm font-medium hover:bg-slate-100">
              Back to course
            </Link>
            {nextLesson && nextIsReleased && (
              <Link
                to={`/courses/${courseId}/lessons/${nextLesson.id}`}
                className="rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-white hover:bg-primary-dark"
              >
                Go to next lesson
              </Link>
            )}
          </>
        ) : (
          <>
            <Link
              to={`/courses/${courseId}/lessons/${lessonId}`}
              className="rounded-md border border-slate-400 px-4 py-2.5 text-sm font-medium hover:bg-slate-100"
            >
              Review the lesson
            </Link>
            <Link
              to={`/courses/${courseId}/lessons/${lessonId}/mcq`}
              className="rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-white hover:bg-primary-dark"
            >
              Retry the MCQ
            </Link>
          </>
        )}
      </div>
    </section>
  )
}
