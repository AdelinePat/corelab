import { Button } from '@/components/Button'
import { FormError } from '@/components/FormError'
import { useMyCourseProgress } from '@/features/courses/use-courses'
import { formatDate } from '@/lib/format'
import { useMarkLessonRead } from './use-lesson'

type MarkAsReadBoxProps = { courseId: number; lessonId: number }

// A lesson without MCQ: the student says "I read it", and the lesson counts as
// completed in the progress of the course. POST /api/me/lessons/:lessonId/read
export function MarkAsReadBox({ courseId, lessonId }: MarkAsReadBoxProps) {
  const progress = useMyCourseProgress(courseId)
  const markRead = useMarkLessonRead()

  const readAt = progress.data?.lessons.find((line) => line.lessonId === lessonId)?.readAt ?? null

  if (readAt) {
    return (
      <p className="rounded-md border border-jade bg-jade/10 px-3 py-2 text-emerald-900">
        ✓ Marked as read on {formatDate(readAt)}
      </p>
    )
  }
  if (markRead.isSuccess) {
    // the progress is reloading: show the result right away
    return <p className="rounded-md border border-jade bg-jade/10 px-3 py-2 text-emerald-900">✓ Marked as read</p>
  }

  return (
    <>
      <p className="text-slate-600">No MCQ for this lesson. Mark it as read once you are done: it counts in your progress.</p>
      <Button onClick={() => markRead.mutate(lessonId)} disabled={markRead.isPending}>
        {markRead.isPending ? 'Saving…' : 'Mark as read'}
      </Button>
      {markRead.isError && <FormError message="Could not save. Please try again." />}
    </>
  )
}
