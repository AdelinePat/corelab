import type { UseQueryResult } from '@tanstack/react-query'
import { Link } from 'react-router'
import { ErrorState } from '@/components/ErrorState'
import type { AdminLesson } from './courses-api'
import { sortLessons } from './lesson-fields'

type LessonsCardProps = { courseId: number; lessons: UseQueryResult<AdminLesson[]> }

// the lessons of the course. One click on a lesson opens its page:
// content, edit, MCQ (the admin never needs to know a lesson id)
export function LessonsCard({ courseId, lessons }: LessonsCardProps) {
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-5 text-sm">
      <h2 className="text-lg font-semibold">Lessons</h2>
      {lessons.isPending ? (
        <p className="text-slate-600">Loading the lessons…</p>
      ) : lessons.isError ? (
        <ErrorState error={lessons.error} />
      ) : lessons.data.length === 0 ? (
        <p className="text-slate-600">No lesson yet: import the first one.</p>
      ) : (
        <ol className="divide-y divide-slate-200 rounded-md border border-slate-200">
          {sortLessons(lessons.data).map((lesson) => (
            <li key={lesson.id}>
              <Link
                to={`/admin/courses/${courseId}/lessons/${lesson.id}`}
                className="flex items-center gap-2 p-3 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-primary"
              >
                <span className="w-8 text-slate-500">{lesson.position}.</span>
                <span className="min-w-0 flex-1 font-medium text-primary underline-offset-2 hover:underline">
                  {lesson.title}
                </span>
                <span aria-hidden="true" className="text-slate-400">
                  ›
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
