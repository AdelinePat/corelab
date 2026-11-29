import { useState } from 'react'
import { Button } from '@/components/Button'
import { FormError } from '@/components/FormError'
import { toFormError } from '@/features/auth/error-message'
import { assignCourses, unassignCourses } from './classes-api'
import { LessonSchedule } from './LessonSchedule'
import { useAllCourses, useClassChange, useClassCourses } from './use-classes'

// the courses a class can see, and when each lesson opens for it
export function ClassCoursesCard({ classId }: { classId: number }) {
  const assigned = useClassCourses(classId)
  const allCourses = useAllCourses()
  const assign = useClassChange(classId, (courseId: number) => assignCourses(classId, [courseId]))
  const unassign = useClassChange(classId, (courseId: number) => unassignCourses(classId, [courseId]))

  const [toAssign, setToAssign] = useState('') // the course id chosen in the <select>, as text
  const [confirmingId, setConfirmingId] = useState<number | null>(null) // removal asked, waiting for "Confirm"
  const [openId, setOpenId] = useState<number | null>(null) // the course whose lessons are shown

  const assignedIds = new Set((assigned.data ?? []).map((course) => course.id))
  const available = (allCourses.data ?? []).filter((course) => !assignedIds.has(course.id))

  function onAssign() {
    if (!toAssign) return
    assign.mutate(Number(toAssign), { onSuccess: () => setToAssign('') })
  }

  function onConfirmRemove(courseId: number) {
    unassign.mutate(courseId, {
      onSuccess: () => {
        setConfirmingId(null)
        if (openId === courseId) setOpenId(null)
      },
    })
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-5 text-sm">
      <h2 className="text-lg font-semibold">Courses</h2>

      {assigned.isPending ? (
        <p className="text-slate-600">Loading the courses…</p>
      ) : assigned.isError ? (
        <FormError {...toFormError(assigned.error)} />
      ) : assigned.data.length === 0 ? (
        <p className="text-slate-600">No course assigned: the students of this class see nothing yet.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {assigned.data.map((course) => (
            <li key={course.id} className="rounded-md border border-slate-200">
              <div className="flex flex-wrap items-center gap-2 p-3">
                <p className="min-w-0 flex-1 font-medium">{course.title}</p>
                <Button
                  variant="secondary"
                  aria-expanded={openId === course.id}
                  onClick={() => setOpenId(openId === course.id ? null : course.id)}
                >
                  {openId === course.id ? 'Hide lessons' : 'Release dates'}
                </Button>
                {confirmingId === course.id ? (
                  <>
                    <Button onClick={() => onConfirmRemove(course.id)} disabled={unassign.isPending}>
                      Confirm removal
                    </Button>
                    <Button variant="secondary" onClick={() => setConfirmingId(null)}>
                      Cancel
                    </Button>
                  </>
                ) : (
                  <Button variant="secondary" onClick={() => setConfirmingId(course.id)}>
                    Remove
                  </Button>
                )}
              </div>
              {confirmingId === course.id && (
                <p className="border-t border-slate-200 bg-tangerine/10 p-3">
                  The students will not see this course any more, and its release dates for this class are deleted.
                  Their MCQ results are kept.
                </p>
              )}
              {openId === course.id && <LessonSchedule classId={classId} courseId={course.id} />}
            </li>
          ))}
        </ul>
      )}
      {unassign.isError && <FormError {...toFormError(unassign.error)} />}

      <div className="flex flex-wrap items-end gap-3 border-t border-slate-200 pt-4">
        <label className="flex flex-col gap-1">
          <span className="font-semibold">Assign a course</span>
          <select
            value={toAssign}
            onChange={(event) => setToAssign(event.target.value)}
            className="h-10 w-64 rounded-md border border-slate-400 bg-white px-2"
          >
            <option value="">{available.length === 0 ? 'No other course' : 'Choose a course'}</option>
            {available.map((course) => (
              <option key={course.id} value={course.id}>
                {course.title}
              </option>
            ))}
          </select>
        </label>
        <Button onClick={onAssign} disabled={!toAssign || assign.isPending}>
          {assign.isPending ? 'Assigning…' : 'Assign'}
        </Button>
      </div>
      {assign.isError && <FormError {...toFormError(assign.error)} />}
    </section>
  )
}
