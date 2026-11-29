import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { Button } from '@/components/Button'
import { ErrorState } from '@/components/ErrorState'
import { FormError } from '@/components/FormError'
import { Spinner } from '@/components/Spinner'
import { toFormError } from '@/features/auth/error-message'
import type { ClassWithMembers } from '@/types/admin'
import { ClassCoursesCard } from './ClassCoursesCard'
import { MembersCard } from './MembersCard'
import { useClass, useRenameClass } from './use-classes'

// /admin/classes/:classId: the name, the students, the courses and their release dates
export function ClassPage() {
  const classId = Number(useParams().classId)
  const classRoom = useClass(classId)

  if (classRoom.isPending) return <Spinner label="Loading the class…" />
  if (classRoom.isError) return <ErrorState error={classRoom.error} notFoundText="This class does not exist." />

  return (
    <section className="flex flex-col gap-6">
      <nav aria-label="Breadcrumb" className="text-sm text-slate-600">
        <Link to="/admin/classes" className="underline">
          Classes
        </Link>{' '}
        / <span className="text-slate-900">{classRoom.data.name}</span>
      </nav>
      <ClassName classRoom={classRoom.data} />
      <div className="grid gap-6 lg:grid-cols-2">
        <MembersCard classRoom={classRoom.data} />
        <ClassCoursesCard classId={classId} />
      </div>
    </section>
  )
}

// the title, with a "Rename" button that turns it into a small form
function ClassName({ classRoom }: { classRoom: ClassWithMembers }) {
  const rename = useRenameClass(classRoom.id)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(classRoom.name)

  function startEditing() {
    setName(classRoom.name) // start from the current name, not an old draft
    rename.reset() // no old error message
    setEditing(true)
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    rename.mutate(name, { onSuccess: () => setEditing(false) })
  }

  if (!editing) {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">{classRoom.name}</h1>
        <Button variant="secondary" onClick={startEditing}>
          Rename
        </Button>
        <Link to={`/admin/progress?classId=${classRoom.id}`} className="text-sm text-primary underline">
          See the progress
        </Link>
      </div>
    )
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3">
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-medium">Class name</span>
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={255}
          autoFocus
          className="h-10 w-72 rounded-md border border-slate-400 px-3"
        />
      </label>
      <Button type="submit" disabled={!name.trim() || rename.isPending}>
        {rename.isPending ? 'Saving…' : 'Save'}
      </Button>
      <Button variant="secondary" onClick={() => setEditing(false)}>
        Cancel
      </Button>
      {rename.isError && (
        <div className="w-full">
          <FormError {...toFormError(rename.error)} />
        </div>
      )}
    </form>
  )
}
