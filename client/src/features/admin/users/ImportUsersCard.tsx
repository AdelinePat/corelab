import { useState, type FormEvent } from 'react'
import { Button } from '@/components/Button'
import { FormError } from '@/components/FormError'
import { toFormError } from '@/features/auth/error-message'
import { importErrorLines } from '../import-problems'
import { splitInvites } from './invites'
import { ResendInviteButton } from './ResendInviteButton'
import { useImportUsers } from './use-users'

// a small example the admin can download and fill in (separator ";", like Excel in French)
const SAMPLE_CSV =
  'lastname;firstname;email;dateOfBirth;role\n' +
  'Smith;Alice;alice.smith@example.com;2004-05-17;student\n' +
  'Martin;Bob;bob.martin@example.com;2003-11-02;\n'

// Import users from a CSV file: POST /api/users/import
export function ImportUsersCard() {
  const importUsers = useImportUsers()
  const [file, setFile] = useState<File | null>(null)
  // changing the key of the <input type="file"> empties it (a file input cannot be emptied by code)
  const [inputKey, setInputKey] = useState(0)

  function onSubmit(event: FormEvent) {
    event.preventDefault() // stay on the page: no browser form submit
    if (!file) return
    importUsers.mutate(file, {
      onSuccess: () => {
        setFile(null)
        setInputKey((key) => key + 1)
      },
    })
  }

  const problems = importUsers.isError ? importErrorLines(importUsers.error) : []
  const formError = importUsers.isError ? toFormError(importUsers.error) : null

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-5 text-sm">
      <h2 className="text-lg font-semibold">Import users</h2>
      <p className="text-slate-600">
        A CSV file with a <code>;</code> separator and these columns: <code>lastname</code>, <code>firstname</code>,{' '}
        <code>email</code>, <code>dateOfBirth</code> (YYYY-MM-DD) and, if you want, <code>role</code> (
        <code>student</code> by default, or <code>admin</code>).{' '}
        <a
          href={`data:text/csv;charset=utf-8,${encodeURIComponent(SAMPLE_CSV)}`}
          download="users-sample.csv"
          className="text-primary underline"
        >
          Download a sample file
        </a>
      </p>
      <p className="text-slate-600">
        If one line is wrong, nothing is imported: fix the lines listed below and send the file again. Each new user
        gets an email with a link to choose their password (it works for 7 days).
      </p>

      <form onSubmit={onSubmit} className="flex flex-wrap items-center gap-3">
        <label className="flex flex-col gap-1">
          <span className="font-medium">CSV file</span>
          <input
            key={inputKey}
            type="file"
            accept=".csv,text/csv"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
            className="text-sm file:mr-3 file:rounded-md file:border file:border-slate-400 file:bg-white file:px-3 file:py-2"
          />
        </label>
        <Button type="submit" disabled={!file || importUsers.isPending} className="self-end">
          {importUsers.isPending ? 'Importing…' : 'Import'}
        </Button>
      </form>

      {formError && (
        <FormError message={formError.message} items={problems.length > 0 ? problems : formError.items} />
      )}
      {importUsers.isSuccess && <ImportResultBox invites={importUsers.data.invites} />}
    </section>
  )
}

// after the import: the emails that left, and the ones to send again
function ImportResultBox({ invites }: { invites: Parameters<typeof splitInvites>[0] }) {
  const { sentCount, failed } = splitInvites(invites)

  return (
    <div className="flex flex-col gap-2">
      <p role="status" className="rounded-md border border-jade bg-jade/10 px-3 py-2 text-emerald-900">
        ✓ Import done: {invites.length} new user{invites.length === 1 ? '' : 's'} in the list.{' '}
        {sentCount} invitation email{sentCount === 1 ? '' : 's'} sent.
      </p>
      {failed.length > 0 && (
        <div role="alert" className="rounded-md border border-orange-300 bg-orange-50 px-3 py-2 text-orange-900">
          <p className="font-medium">
            {failed.length} email{failed.length === 1 ? ' was' : 's were'} not sent. The accounts are created: send the
            link again.
          </p>
          <ul className="mt-2 flex flex-col gap-1">
            {failed.map((invite) => (
              <li key={invite.userId} className="flex flex-wrap items-center gap-2">
                <span>{invite.email}</span>
                <ResendInviteButton userId={invite.userId} label="Send again" />
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
