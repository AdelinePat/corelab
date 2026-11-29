import { ApiError } from '@/lib/api-client'
import type { ImportProblem } from '@/types/admin'

function isImportProblem(value: unknown): value is ImportProblem {
  if (typeof value !== 'object' || value === null) return false
  const item = value as Record<string, unknown>
  return typeof item.line === 'number' && typeof item.message === 'string'
}

// The server answers 422 with details = [{ line, message }] when a CSV file is
// not valid. We turn them into lines the admin can read ("Line 3: email duplicated").
// Shared by every CSV import of the admin (users, MCQs).
export function importErrorLines(error: unknown): string[] {
  if (!(error instanceof ApiError) || !Array.isArray(error.details)) return []
  return error.details
    .filter(isImportProblem)
    .sort((a, b) => a.line - b.line)
    .map((problem) => `Line ${problem.line}: ${problem.message}`)
}
