import { Link } from 'react-router'
import { formatDateTime, formatPoints } from '@/lib/format'
import type { ExamHistory } from './exam-history-api'

type ExamHistoryListProps = {
  history: ExamHistory
  // admin only: a link to the detail of each attempt (the student never sees the right answers)
  detailLink?: (attemptId: number) => string
}

// every attempt, course by course then lesson by lesson, newest attempt first
export function ExamHistoryList({ history, detailLink }: ExamHistoryListProps) {
  if (history.courses.length === 0) {
    return <p className="text-sm text-slate-600">No MCQ attempt yet.</p>
  }

  return (
    <div className="flex flex-col gap-4">
      {history.courses.map((course) => (
        <section key={course.id} className="flex flex-col gap-3">
          <h3 className="font-semibold">{course.title}</h3>
          {course.lessons.map((lesson) => (
            <div key={lesson.id} className="overflow-x-auto rounded-md border border-slate-200">
              <p className="border-b border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium">
                {lesson.position}. {lesson.title}{' '}
                <span className="font-normal text-slate-500">
                  · {lesson.attempts.length} {lesson.attempts.length === 1 ? 'attempt' : 'attempts'}
                </span>
              </p>
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-medium">Date</th>
                    <th className="px-3 py-2 font-medium">Version</th>
                    <th className="px-3 py-2 font-medium">Score</th>
                    <th className="px-3 py-2 font-medium">Result</th>
                    {detailLink && (
                      <th className="px-3 py-2 font-medium">
                        <span className="sr-only">Details</span>
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {lesson.attempts.map((attempt) => (
                    <tr key={attempt.id} className="border-b border-slate-100 last:border-0">
                      <td className="px-3 py-2">{formatDateTime(attempt.submittedAt)}</td>
                      <td className="px-3 py-2">v{attempt.examVersion}</td>
                      <td className="px-3 py-2 font-medium">{formatPoints(attempt.score, attempt.maxScore)}</td>
                      <td className="px-3 py-2">
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                            attempt.passed ? 'border-jade bg-jade/15' : 'border-tangerine bg-tangerine/20'
                          }`}
                        >
                          {attempt.passed ? 'Passed' : 'Failed'}
                        </span>
                      </td>
                      {detailLink && (
                        <td className="px-3 py-2 text-right">
                          <Link to={detailLink(attempt.id)} className="text-primary underline">
                            See the answers
                          </Link>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </section>
      ))}
    </div>
  )
}
