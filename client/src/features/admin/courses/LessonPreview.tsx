import { FormError } from '@/components/FormError'
import { toFormError } from '@/features/auth/error-message'
import { Blocks } from '@/features/lessons/LessonContent'
import { useLessonPreview } from './use-admin-courses'

// what the students will see (same renderer as the student page)
export function LessonPreview({ lessonId }: { lessonId: number }) {
  const lesson = useLessonPreview(lessonId)
  if (lesson.isPending) return <p className="text-slate-600">Loading the preview…</p>
  if (lesson.isError) return <FormError {...toFormError(lesson.error)} />
  const { blocks } = lesson.data.content
  return (
    <div className="max-h-96 overflow-y-auto rounded-md border border-slate-200 bg-slate-50 p-4">
      {blocks.length === 0 ? <p className="text-slate-600">This lesson has no content.</p> : <Blocks blocks={blocks} />}
    </div>
  )
}
