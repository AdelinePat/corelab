import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Button } from '@/components/Button'
import { ErrorState } from '@/components/ErrorState'
import { FormError } from '@/components/FormError'
import { Spinner } from '@/components/Spinner'
import { toFormError } from '@/features/auth/error-message'
import { useClasses, useCreateClass } from './use-classes'

// /admin/classes: every class, and a form to create one
export function ClassListPage() {
  const classes = useClasses()
  const createClass = useCreateClass()
  const [name, setName] = useState('')

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) return
    createClass.mutate(name, { onSuccess: () => setName('') })
  }

  return (
    <section className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Classes</h1>
        <p className="mt-1 text-slate-600">
          A class groups students. The courses assigned to a class are the courses its students see.
        </p>
      </div>

      <form onSubmit={onSubmit} className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200 bg-white p-5">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium">New class</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={255}
            placeholder="e.g. Bachelor 3 - Marseille"
            className="h-10 w-72 rounded-md border border-slate-400 px-3"
          />
        </label>
        <Button type="submit" disabled={!name.trim() || createClass.isPending}>
          {createClass.isPending ? 'Creating…' : 'Create class'}
        </Button>
        {createClass.isError && (
          <div className="w-full">
            <FormError {...toFormError(createClass.error)} />
          </div>
        )}
      </form>

      {classes.isPending ? (
        <Spinner label="Loading the classes…" />
      ) : classes.isError ? (
        <ErrorState error={classes.error} />
      ) : classes.data.length === 0 ? (
        <p className="rounded-md border border-slate-200 bg-white p-6 text-slate-600">No class yet: create the first one.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {classes.data.map((classRoom) => (
            <li key={classRoom.id}>
              <Link
                to={`/admin/classes/${classRoom.id}`}
                className="flex items-center justify-between rounded-lg border border-slate-200 bg-white p-4 font-medium hover:border-primary"
              >
                {classRoom.name}
                <span aria-hidden="true" className="text-primary">
                  →
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
