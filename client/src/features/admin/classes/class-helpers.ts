import { ApiError } from '@/lib/api-client'
import type { AdminUser, ClassMember } from '@/types/admin'

// ---------- members ----------

const REASONS: Record<string, string> = {
  NOT_FOUND: 'this account does not exist',
  ARCHIVED: 'this account is archived',
  NOT_A_STUDENT: 'only students can join a class',
  ALREADY_IN_ANOTHER_CLASS: 'already in another class (a student belongs to one class only)',
}

// 422 when adding members: details = { problems: [{ userId, reason }] }.
// We give the student's name instead of the id: "Bob Martin: already in another class".
export function memberProblemLines(error: unknown, users: AdminUser[]): string[] {
  if (!(error instanceof ApiError)) return []
  const problems = (error.details as { problems?: unknown } | undefined)?.problems
  if (!Array.isArray(problems)) return []
  const names = new Map(users.map((user) => [user.id, `${user.firstname} ${user.lastname}`]))
  return problems.flatMap((problem: { userId?: unknown; reason?: unknown }) => {
    if (typeof problem?.userId !== 'number' || typeof problem.reason !== 'string') return []
    const who = names.get(problem.userId) ?? `User ${problem.userId}`
    return [`${who}: ${REASONS[problem.reason] ?? problem.reason}`]
  })
}

// the students we can offer to add: not in this class yet (the server checks the other classes)
export function studentsNotInClass(students: AdminUser[], members: ClassMember[]): AdminUser[] {
  const memberIds = new Set(members.map((member) => member.id))
  return students.filter((student) => !memberIds.has(student.id))
}

// ---------- release dates ----------
// <input type="datetime-local"> works with "2026-12-04T09:00" in the admin's own
// time zone, the server with ISO dates in UTC ("2026-12-04T08:00:00.000Z").

const pad = (n: number) => String(n).padStart(2, '0')

export function toLocalInput(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  )
}

// "" (empty field) → null = no release date
export function fromLocalInput(value: string): string | null {
  if (!value) return null
  const date = new Date(value) // a date without "Z" is read in the local time zone
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}
