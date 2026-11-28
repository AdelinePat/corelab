import { Link } from 'react-router'
import { ProgressBar } from '@/components/ProgressBar'
import { formatDate, formatPoints } from '@/lib/format'
import { computeLessonStatuses } from './lesson-status'
import { completionText, computeCompletion } from './progress-text'
import { useMyCourse, useMyCourseProgress } from './use-courses'

type CourseCardProps = {
  courseId: number
  title: string
}

// one course on the student home: progress, and what to do next
export function CourseCard({ courseId, title }: CourseCardProps) {
  const course = useMyCourse(courseId)
  const progress = useMyCourseProgress(courseId)

  const loaded = course.data !== undefined && progress.data !== undefined
  const lessons =
    course.data && progress.data ? computeLessonStatuses(course.data.lessons, progress.data.lessons) : []
  const completion = computeCompletion(lessons) // every lesson counts, with an MCQ or not
  const failed = lessons.find((lesson) => lesson.status === 'failed')
  const next = lessons.find((lesson) => lesson.status === 'available')
  const scheduled = lessons.find((lesson) => lesson.status === 'scheduled')

  return (
    <article className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex h-20 items-end rounded-md bg-primary p-3 text-sm font-semibold text-white">{title}</div>
      <h2 className="text-lg font-semibold">{title}</h2>
      <ProgressBar percent={completion.percent} label={`Progress in ${title}`} />
      <p className="text-sm text-slate-600">{loaded ? completionText(completion) : 'Loading…'}</p>

      {failed ? (
        <p className="rounded-md border border-tangerine bg-tangerine/15 p-2 text-sm">
          <span className="font-semibold">Step failed:</span> {failed.title}
          {failed.progress?.bestScore != null && (
            <> (best {formatPoints(failed.progress.bestScore, failed.progress.bestMaxScore)})</>
          )}
        </p>
      ) : next ? (
        <p className="text-sm">
          <span className="font-semibold">Next:</span> {next.title}
        </p>
      ) : scheduled?.availableFrom ? (
        <p className="text-sm">
          <span className="font-semibold">Next lesson on:</span> {formatDate(scheduled.availableFrom)}
        </p>
      ) : null}

      <Link
        to={`/courses/${courseId}`}
        className="mt-auto rounded-md border border-slate-400 px-4 py-2.5 text-center text-sm font-medium hover:bg-slate-100"
      >
        {failed ? 'Retry the step' : next ? 'Continue' : 'View course'}
      </Link>
    </article>
  )
}
