import { Link, useParams } from 'react-router'
import { ErrorState } from '@/components/ErrorState'
import { Spinner } from '@/components/Spinner'
import { formatDate, formatPoints } from '@/lib/format'
import { useMyLessonExam } from '@/features/exams/use-exam'
import { useMyCourse } from '@/features/courses/use-courses'
import type { InlineNode, LessonBlock } from '@/types/lesson-content'
import { Blocks } from './LessonContent'
import { MarkAsReadBox } from './MarkAsReadBox'
import { useMyLesson } from './use-lesson'

function plainText(nodes: InlineNode[]): string {
  return nodes.map((node) => ('text' in node ? node.text : 'children' in node ? plainText(node.children) : ' ')).join('')
}

// the imported HTML often starts with its own <h1> = the lesson title: don't show it twice
function withoutRepeatedTitle(blocks: LessonBlock[], title: string): LessonBlock[] {
  const [first, ...rest] = blocks
  if (first?.type === 'HEADING' && plainText(first.content.children).trim() === title.trim()) return rest
  return blocks
}

// read a lesson: GET /api/me/courses/:courseId/lessons/:lessonId
export function LessonPage() {
  const params = useParams()
  const courseId = Number(params.courseId)
  const lessonId = Number(params.lessonId)
  const lesson = useMyLesson(courseId, lessonId)
  const exam = useMyLessonExam(lessonId)
  const course = useMyCourse(courseId) // already in memory from the course page: only for its title

  if (lesson.isPending) return <Spinner label="Loading the lesson…" />
  if (lesson.isError) {
    return (
      <div className="flex flex-col gap-4">
        <ErrorState
          error={lesson.error}
          notFoundText="This lesson is not available: it may be locked until you pass the previous MCQ, or not released yet."
        />
        <Link to={`/courses/${courseId}`} className="text-primary underline">
          Back to the course
        </Link>
      </div>
    )
  }

  const { metadata, content } = lesson.data
  const blocks = withoutRepeatedTitle(content.blocks, metadata.title)

  return (
    <section className="flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="text-sm text-slate-600">
        <Link to="/courses" className="underline">
          My courses
        </Link>{' '}
        /{' '}
        <Link to={`/courses/${courseId}`} className="underline">
          {course.data?.title ?? 'Course'}
        </Link>{' '}
        / <span className="text-slate-900">{metadata.title}</span>
      </nav>

      <div className="flex flex-col gap-6 lg:flex-row">
        <article className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white p-6 sm:p-8">
          {content.updatedAt && <p className="text-sm text-slate-500">Updated on {formatDate(content.updatedAt)}</p>}
          <h1 className="mb-6 text-3xl font-semibold">{metadata.title}</h1>
          {blocks.length === 0 ? (
            <p className="text-slate-600">This lesson has no content yet.</p>
          ) : (
            <Blocks blocks={blocks} />
          )}
        </article>

        <aside className="w-full lg:w-72">
          <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-5 text-sm">
            <h2 className="font-semibold">{exam.data ? 'MCQ of this lesson' : 'Your progress'}</h2>
            {exam.isPending ? (
              <p className="text-slate-600">Loading…</p>
            ) : exam.data ? (
              <>
                <p className="text-slate-700">
                  {exam.data.title} · {exam.data.questions.length} questions · pass with{' '}
                  {formatPoints(exam.data.passThreshold, exam.data.maxScore)} correct answers
                </p>
                <Link
                  to={`/courses/${courseId}/lessons/${lessonId}/mcq`}
                  className="rounded-md bg-primary px-4 py-2.5 text-center font-medium text-white hover:bg-primary-dark"
                >
                  Take the MCQ
                </Link>
                <p className="text-slate-600">Pass it to unlock the next lesson.</p>
              </>
            ) : (
              <MarkAsReadBox courseId={courseId} lessonId={lessonId} />
            )}
          </div>
        </aside>
      </div>
    </section>
  )
}
