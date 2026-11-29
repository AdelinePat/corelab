import { useState } from 'react'
import { Button } from '@/components/Button'
import { FormError } from '@/components/FormError'
import { toFormError } from '@/features/auth/error-message'
import { useUsers } from '@/features/admin/users/use-users'
import { filterUsers, sortUsers } from '@/features/admin/users/user-list'
import type { ClassWithMembers } from '@/types/admin'
import { addMembers, removeMembers } from './classes-api'
import { memberProblemLines, studentsNotInClass } from './class-helpers'
import { useClassChange } from './use-classes'

// the students of a class: remove one, or tick several and add them
export function MembersCard({ classRoom }: { classRoom: ClassWithMembers }) {
  const classId = classRoom.id
  const students = useUsers('student')
  const add = useClassChange(classId, (userIds: number[]) => addMembers(classId, userIds))
  const remove = useClassChange(classId, (userId: number) => removeMembers(classId, [userId]))

  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<number[]>([])

  const candidates = sortUsers(filterUsers(studentsNotInClass(students.data ?? [], classRoom.students), search))
  const problems = add.isError ? memberProblemLines(add.error, students.data ?? []) : []

  function toggle(userId: number) {
    // a NEW array each time: React sees the change
    setSelected((previous) => (previous.includes(userId) ? previous.filter((id) => id !== userId) : [...previous, userId]))
  }

  function onAdd() {
    add.mutate(selected, { onSuccess: () => setSelected([]) })
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-5 text-sm">
      <h2 className="text-lg font-semibold">
        Students <span className="font-normal text-slate-500">({classRoom.students.length})</span>
      </h2>

      {classRoom.students.length === 0 ? (
        <p className="text-slate-600">No student in this class yet.</p>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-md border border-slate-200">
          {classRoom.students.map((member) => (
            <li key={member.id} className="flex flex-wrap items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">
                  {member.lastname} {member.firstname}
                  {!member.isActive && (
                    <span className="ml-2 rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs">Archived</span>
                  )}
                </p>
                <p className="text-slate-600">{member.email}</p>
              </div>
              <Button
                variant="secondary"
                disabled={remove.isPending}
                onClick={() => remove.mutate(member.id)}
                aria-label={`Remove ${member.firstname} ${member.lastname} from the class`}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
      {remove.isError && <FormError {...toFormError(remove.error)} />}

      <div className="flex flex-col gap-3 border-t border-slate-200 pt-4">
        <h3 className="font-semibold">Add students</h3>
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search a student"
          aria-label="Search a student"
          className="h-10 rounded-md border border-slate-400 px-3"
        />
        {students.isPending ? (
          <p className="text-slate-600">Loading the students…</p>
        ) : candidates.length === 0 ? (
          <p className="text-slate-600">No other student to add.</p>
        ) : (
          <ul className="max-h-60 overflow-y-auto rounded-md border border-slate-200">
            {candidates.map((student) => (
              <li key={student.id}>
                <label className="flex cursor-pointer items-center gap-3 p-2 hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={selected.includes(student.id)}
                    onChange={() => toggle(student.id)}
                    className="h-4 w-4 accent-primary"
                  />
                  <span>
                    {student.lastname} {student.firstname} <span className="text-slate-500">· {student.email}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
        <Button onClick={onAdd} disabled={selected.length === 0 || add.isPending} className="self-start">
          {add.isPending
            ? 'Adding…'
            : selected.length === 0
              ? 'Add students'
              : `Add ${selected.length} student${selected.length > 1 ? 's' : ''}`}
        </Button>
        {add.isError && (
          <FormError
            message={problems.length > 0 ? 'Nobody was added:' : toFormError(add.error).message}
            items={problems}
          />
        )}
      </div>
    </section>
  )
}
