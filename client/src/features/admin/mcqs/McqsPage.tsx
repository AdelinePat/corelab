import { useState } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/Button'
import { ErrorState } from '@/components/ErrorState'
import { Spinner } from '@/components/Spinner'
import { formatDate } from '@/lib/format'
import { useAllCourses } from '../classes/use-classes'
import { McqQuestions } from './McqQuestionList'
import type { McqVersion } from './mcqs-api'
import { mcqLines, thresholdText } from './mcq-helpers'
import { ThresholdForm } from './ThresholdForm'
import { useMcqs } from './use-mcqs'

// /admin/mcqs: an overview of every MCQ. To add an MCQ or a new version,
// the admin goes to the lesson (Courses › course › lesson): no lesson id to know.
export function McqsPage() {
  const mcqs = useMcqs()
  const courses = useAllCourses()
  const [currentOnly, setCurrentOnly] = useState(true)

  const courseTitle = new Map((courses.data ?? []).map((course) => [course.id, course.title]))

  return (
    <section className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">MCQs</h1>
        <p className="mt-1 text-slate-600">
          Every MCQ, lesson by lesson. 1 point per question. To add an MCQ or a new version, open the lesson from the{' '}
          <Link to="/admin/courses" className="text-primary underline">
            Courses
          </Link>{' '}
          page.
        </p>
      </div>

      <section className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-5 text-sm">
        <label className="flex items-center gap-2 self-end">
          <input
            type="checkbox"
            checked={!currentOnly}
            onChange={() => setCurrentOnly(!currentOnly)}
            className="h-4 w-4 accent-primary"
          />
          Show the old versions too
        </label>

        {mcqs.isPending ? (
          <Spinner label="Loading the MCQs…" />
        ) : mcqs.isError ? (
          <ErrorState error={mcqs.error} />
        ) : mcqs.data.length === 0 ? (
          <p className="text-slate-600">No MCQ yet: open a lesson from the Courses page to add one.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {mcqLines(mcqs.data, currentOnly).map((version) => (
              <McqRow
                key={version.examId}
                version={version}
                courseTitle={courseTitle.get(version.courseId) ?? `Course ${version.courseId}`}
              />
            ))}
          </ul>
        )}
      </section>
    </section>
  )
}

function McqRow({ version, courseTitle }: { version: McqVersion; courseTitle: string }) {
  const [editing, setEditing] = useState(false)
  const [showQuestions, setShowQuestions] = useState(false)

  return (
    <li className={`rounded-md border ${version.isCurrent ? 'border-slate-200' : 'border-dashed border-slate-300 bg-slate-50'}`}>
      <div className="flex flex-wrap items-center gap-3 p-3">
        <div className="min-w-0 flex-1">
          <p className="font-medium">
            {version.title}{' '}
            <span className="font-normal text-slate-500">
              · v{version.version}
              {version.isCurrent ? '' : ' (old version)'}
            </span>
          </p>
          <p className="text-slate-600">
            {courseTitle} ›{' '}
            <Link to={`/admin/courses/${version.courseId}/lessons/${version.lessonId}`} className="text-primary underline">
              {version.lessonTitle}
            </Link>{' '}
            · {version.questionCount} questions · threshold <span className="font-medium">{thresholdText(version)}</span> ·{' '}
            {formatDate(version.createdAt)}
          </p>
        </div>
        <Button variant="secondary" aria-expanded={showQuestions} onClick={() => setShowQuestions(!showQuestions)}>
          {showQuestions ? 'Hide questions' : 'Questions'}
        </Button>
        <Button variant="secondary" onClick={() => setEditing(!editing)}>
          Threshold
        </Button>
      </div>
      {editing && <ThresholdForm exam={version} onDone={() => setEditing(false)} />}
      {showQuestions && <McqQuestions examId={version.examId} />}
    </li>
  )
}
