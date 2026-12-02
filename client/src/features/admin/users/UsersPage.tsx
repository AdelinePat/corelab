import { useState } from 'react'
import { Link } from 'react-router'
import { ErrorState } from '@/components/ErrorState'
import { Spinner } from '@/components/Spinner'
import { ImportUsersCard } from './ImportUsersCard'
import { ResendInviteButton } from './ResendInviteButton'
import { filterUsers, sortUsers } from './user-list'
import type { RoleFilter } from './users-api'
import { useUsers } from './use-users'

const ROLE_FILTERS: { value: RoleFilter; label: string }[] = [
  { value: 'all', label: 'Everybody' },
  { value: 'student', label: 'Students' },
  { value: 'admin', label: 'Admins' },
]

// /admin/users: the list of users (GET /api/users) and the CSV import
export function UsersPage() {
  // the role filter is sent to the server (?role=); the search is done here, on the list we have
  const [role, setRole] = useState<RoleFilter>('all')
  const [search, setSearch] = useState('')
  const users = useUsers(role)

  const shown = users.data ? sortUsers(filterUsers(users.data, search)) : []

  return (
    <section className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold">Manage users</h1>
        <p className="mt-1 text-slate-600">
          Every account of Corelab. Add students and admins with a CSV file. Click a student to see their progress.
        </p>
      </div>

      <ImportUsersCard />

      <section className="flex flex-col gap-4 rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Search</span>
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Name or email"
              className="h-10 w-64 rounded-md border border-slate-400 px-3"
            />
          </label>
          <fieldset className="flex gap-1 text-sm">
            <legend className="sr-only">Role</legend>
            {ROLE_FILTERS.map((filter) => (
              <button
                key={filter.value}
                type="button"
                aria-pressed={role === filter.value}
                onClick={() => setRole(filter.value)}
                className={`rounded-md border px-3 py-2 ${role === filter.value ? 'border-primary bg-primary text-white' : 'border-slate-400 bg-white hover:bg-slate-100'}`}
              >
                {filter.label}
              </button>
            ))}
          </fieldset>
          {users.data && (
            <p className="ml-auto text-sm text-slate-600">
              {shown.length} of {users.data.length} user{users.data.length === 1 ? '' : 's'}
            </p>
          )}
        </div>

        {users.isPending ? (
          <Spinner label="Loading the users…" />
        ) : users.isError ? (
          <ErrorState error={users.error} />
        ) : shown.length === 0 ? (
          <p className="text-sm text-slate-600">
            {users.data.length === 0 ? 'No user yet: import a CSV file.' : 'No user matches your search.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b-2 border-slate-800">
                <tr>
                  <th className="py-2 pr-4">Name</th>
                  <th className="py-2 pr-4">Email</th>
                  <th className="py-2 pr-4">Role</th>
                  <th className="py-2">Password link</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((user) => (
                  <tr key={user.id} className="border-b border-slate-200">
                    <td className="py-2 pr-4 font-medium">
                      {/* a student has a progress page: one click from the list */}
                      {user.role === 'student' ? (
                        <Link
                          to={`/admin/students/${user.id}`}
                          className="text-primary underline-offset-2 hover:underline"
                          aria-label={`See the progress of ${user.firstname} ${user.lastname}`}
                        >
                          {user.lastname} {user.firstname}
                        </Link>
                      ) : (
                        <>
                          {user.lastname} {user.firstname}
                        </>
                      )}
                    </td>
                    <td className="py-2 pr-4">{user.email}</td>
                    <td className="py-2 pr-4">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${user.role === 'admin' ? 'border-tangerine bg-tangerine/20' : 'border-sky bg-sky/30'}`}
                      >
                        {user.role === 'admin' ? 'Admin' : 'Student'}
                      </span>
                    </td>
                    <td className="py-2">
                      <ResendInviteButton userId={user.id} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  )
}
