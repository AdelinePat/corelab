import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Button } from '@/components/Button'
import { FormError } from '@/components/FormError'
import { toFormError } from '@/features/auth/error-message'
import { useStudentsWithoutClass } from '@/features/admin/users/use-users'
import { filterUsers, sortUsers } from '@/features/admin/users/user-list'
import type { ClassWithMembers } from '@/types/admin'
import { addMembers, removeMembers } from './classes-api'
import { keepExisting, memberProblemLines, studentsNotInClass, toggleAll, toggleId } from './class-helpers'
import { useClassChange } from './use-classes'

// the students of a class: tick several to remove them, or tick several to add them
export function MembersCard({ classRoom }: { classRoom: ClassWithMembers }) {
  const classId = classRoom.id
  // only the students in NO class: one already in another class cannot join this one
  const students = useStudentsWithoutClass()
  const queryClient = useQueryClient()
  const add = useClassChange(classId, (userIds: number[]) => addMembers(classId, userIds))
  const remove = useClassChange(classId, (userIds: number[]) => removeMembers(classId, userIds))
  // after a change of members, the list of free students changes too
  const reloadFreeStudents = () => queryClient.invalidateQueries({ queryKey: ['admin', 'users'] })

  const [search, setSearch] = useState('')
  const [selected, setSelected] = useState<number[]>([])
  // the members ticked for removal, and whether we are on the "Are you sure?" step
  const [toRemoveRaw, setToRemove] = useState<number[]>([])
  const [confirming, setConfirming] = useState(false)

  const memberIds = classRoom.students.map((member) => member.id)
  const toRemove = keepExisting(toRemoveRaw, memberIds)
  const allTicked = memberIds.length > 0 && toRemove.length === memberIds.length

  const candidates = sortUsers(filterUsers(studentsNotInClass(students.data ?? [], classRoom.students), search))
  const problems = add.isError ? memberProblemLines(add.error, students.data ?? []) : []

  function toggle(userId: number) {
    setSelected((previous) => toggleId(previous, userId))
  }

  function toggleMember(userId: number) {
    setConfirming(false)
    setToRemove((previous) => toggleId(keepExisting(previous, memberIds), userId))
  }

  function onRemove() {
    remove.mutate(toRemove, {
      onSuccess: () => {
        setToRemove([])
        setConfirming(false)
        void reloadFreeStudents()
      },
    })
  }

  function onAdd() {
    add.mutate(selected, {
      onSuccess: () => {
        setSelected([])
        void reloadFreeStudents()
      },
    })
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-5 text-sm">
      <h2 className="text-lg font-semibold">
        Students <span className="font-normal text-slate-500">({classRoom.students.length})</span>
      </h2>

      {classRoom.students.length === 0 ? (
        <p className="text-slate-600">No student in this class yet.</p>
      ) : (
        <>
          <label className="flex items-center gap-3 self-start">
            <input
              type="checkbox"
              checked={allTicked}
              onChange={() => {
                setConfirming(false)
                setToRemove(toggleAll(toRemove, memberIds))
              }}
              className="h-4 w-4 accent-primary"
            />
            Select all
          </label>
          <ul className="max-h-80 divide-y divide-slate-200 overflow-y-auto rounded-md border border-slate-200">
            {classRoom.students.map((member) => (
              <li key={member.id}>
                <label className="flex cursor-pointer items-center gap-3 p-3 hover:bg-slate-50">
                  <input
                    type="checkbox"
                    checked={toRemove.includes(member.id)}
                    onChange={() => toggleMember(member.id)}
                    className="h-4 w-4 accent-primary"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">
                      {member.lastname} {member.firstname}
                      {!member.isActive && (
                        <span className="ml-2 rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs">
                          Archived
                        </span>
                      )}
                    </span>
                    <span className="block text-slate-600">{member.email}</span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          {confirming ? (
            // second step: removing students is not undone by a click
            <div role="alert" className="flex flex-wrap items-center gap-2 rounded-md border border-red-300 bg-red-50 p-3">
              <span className="flex-1">
                Remove {toRemove.length} student{toRemove.length > 1 ? 's' : ''} from {classRoom.name}? Their results are
                kept.
              </span>
              <Button onClick={onRemove} disabled={remove.isPending}>
                {remove.isPending ? 'Removing…' : 'Yes, remove'}
              </Button>
              <Button variant="secondary" onClick={() => setConfirming(false)}>
                Cancel
              </Button>
            </div>
          ) : (
            <Button
              variant="secondary"
              onClick={() => setConfirming(true)}
              disabled={toRemove.length === 0}
              className="self-start"
            >
              {toRemove.length === 0
                ? 'Remove students'
                : `Remove ${toRemove.length} student${toRemove.length > 1 ? 's' : ''}`}
            </Button>
          )}
        </>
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
          <p className="text-slate-600">No student to add: every student is already in a class (a student can be in one class only).</p>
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
