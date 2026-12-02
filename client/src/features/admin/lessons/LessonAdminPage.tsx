import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { Button } from '@/components/Button'
import { ErrorState } from '@/components/ErrorState'
import { Spinner } from '@/components/Spinner'
import { EditLessonForm } from '../courses/EditLessonForm'
import { LessonPreview } from '../courses/LessonPreview'
import { LessonContentEditor } from '../lesson-editor/LessonContentEditor'
import { useLessonDraft } from '../lesson-editor/use-lesson-draft'
import { useCourse, useCourseLessons } from '../courses/use-admin-courses'
import { ImportMcqForm } from '../mcqs/ImportMcqForm'
import { McqQuestionList } from '../mcqs/McqQuestionList'
import { thresholdText } from '../mcqs/mcq-helpers'
import { ThresholdForm } from '../mcqs/ThresholdForm'
import { useLessonMcq } from '../mcqs/use-mcqs'
import { DuplicateLessonForm } from './DuplicateLessonForm'
import { findLesson, hasNoMcq } from './lesson-page'

// /admin/courses/:courseId/lessons/:lessonId: everything about one lesson
// (content, edit, current MCQ, new MCQ version). Reached from the course page.
export function LessonAdminPage() {
  const params = useParams()
  const courseId = Number(params.courseId)
  const lessonId = Number(params.lessonId)
  const course = useCourse(courseId)
  const lessons = useCourseLessons(courseId)
  const draft = useLessonDraft(lessonId) // only to say "a draft is waiting": the editor loads it itself
  const [editing, setEditing] = useState(false)
  const [duplicating, setDuplicating] = useState(false)
  const [editingContent, setEditingContent] = useState(false)

  if (course.isPending || lessons.isPending) return <Spinner label="Loading the lesson…" />
  if (course.isError) return <ErrorState error={course.error} notFoundText="This course does not exist." />
  if (lessons.isError) return <ErrorState error={lessons.error} />

  const lesson = findLesson(lessons.data, lessonId)
  if (!lesson) {
    return (
      <section className="flex flex-col gap-3">
        <p className="text-slate-700">This lesson is not in the course {course.data.title}.</p>
        <Link to={`/admin/courses/${courseId}`} className="text-primary underline">
          Back to the course
        </Link>
      </section>
    )
  }

  return (
    <section className="flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="text-sm text-slate-600">
        <Link to="/admin/courses" className="underline">
          Courses
        </Link>{' '}
        /{' '}
        <Link to={`/admin/courses/${courseId}`} className="underline">
          {course.data.title}
        </Link>{' '}
        / <span className="text-slate-900">{lesson.title}</span>
      </nav>

      <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-5 text-sm">
        {editing ? (
          <EditLessonForm courseId={courseId} lesson={lesson} onDone={() => setEditing(false)} />
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="min-w-0 flex-1 text-2xl font-semibold">
              <span className="text-slate-500">{lesson.position}.</span> {lesson.title}
            </h1>
            <Button variant="secondary" onClick={() => setEditing(true)}>
              Edit title &amp; position
            </Button>
            <Button variant="secondary" aria-expanded={duplicating} onClick={() => setDuplicating(!duplicating)}>
              Duplicate
            </Button>
          </div>
        )}
        {duplicating && !editing && <DuplicateLessonForm lesson={lesson} onDone={() => setDuplicating(false)} />}
      </div>

      {editingContent ? (
        // full width while editing: the MCQ comes back when the admin saves or cancels
        <section className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-5 text-sm">
          <h2 className="text-lg font-semibold">Edit the content</h2>
          <LessonContentEditor lessonId={lessonId} onDone={() => setEditingContent(false)} />
        </section>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
          <section className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-5 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="flex-1 text-lg font-semibold">Content</h2>
              <Button variant="secondary" onClick={() => setEditingContent(true)}>
                {draft.data ? 'Continue the draft' : 'Edit the content'}
              </Button>
            </div>
            <p className="text-slate-600">What the students see.</p>
            {draft.data && (
              <p className="rounded-md bg-sky/20 px-3 py-2 text-slate-800">
                A draft with unpublished changes is waiting: the students do not see it yet.
              </p>
            )}
            <LessonPreview lessonId={lessonId} />
          </section>
          <McqSection lessonId={lessonId} lessonTitle={lesson.title} />
        </div>
      )}
    </section>
  )
}

// the current MCQ of the lesson + the form to add one / submit a new version
function McqSection({ lessonId, lessonTitle }: { lessonId: number; lessonTitle: string }) {
  const mcq = useLessonMcq(lessonId)
  const [editingThreshold, setEditingThreshold] = useState(false)
  const [showQuestions, setShowQuestions] = useState(false)

  if (mcq.isPending) return <Spinner label="Loading the MCQ…" />
  if (mcq.isError && !hasNoMcq(mcq.error)) return <ErrorState error={mcq.error} />

  const current = mcq.data // undefined = no MCQ yet (404)

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white text-sm">
        <h2 className="px-5 pt-5 text-lg font-semibold">MCQ</h2>
        {current ? (
          <>
            <div className="flex flex-col gap-1 px-5">
              <p className="font-medium">
                {current.title} <span className="font-normal text-slate-500">· version {current.version}</span>
              </p>
              <p className="text-slate-600">
                {current.questions.length} questions · threshold{' '}
                <span className="font-medium">{thresholdText(current)}</span> points to pass
              </p>
            </div>
            <div className="flex flex-wrap gap-2 px-5 pb-3">
              <Button variant="secondary" aria-expanded={showQuestions} onClick={() => setShowQuestions(!showQuestions)}>
                {showQuestions ? 'Hide the questions' : 'See the questions'}
              </Button>
              <Button variant="secondary" onClick={() => setEditingThreshold(!editingThreshold)}>
                Change the threshold
              </Button>
            </div>
            {editingThreshold && <ThresholdForm exam={current} onDone={() => setEditingThreshold(false)} />}
            {showQuestions && <McqQuestionList questions={current.questions} />}
          </>
        ) : (
          <p className="px-5 pb-5 text-slate-600">
            No MCQ for this lesson yet.
          </p>
        )}
      </section>

      {/* key: after a new version, the form starts again with the new title */}
      <ImportMcqForm
        key={current?.examId ?? 'none'}
        lessonId={lessonId}
        hasMcq={!!current}
        defaultTitle={current?.title ?? `${lessonTitle} MCQ`}
      />
    </div>
  )
}
