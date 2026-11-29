import type { LessonStatus } from './lesson-status'

// colour AND words: never colour alone
const BADGES: Record<LessonStatus, { label: string; className: string }> = {
  passed: { label: 'Passed', className: 'bg-jade/15 text-emerald-900 border-jade' },
  failed: { label: 'Step failed', className: 'bg-tangerine/20 text-orange-900 border-tangerine' },
  read: { label: 'Read', className: 'bg-jade/15 text-emerald-900 border-jade' },
  available: { label: 'Available', className: 'bg-sky/30 text-slate-900 border-sky' },
  locked: { label: 'Locked', className: 'bg-slate-100 text-slate-600 border-slate-300' },
  scheduled: { label: 'Scheduled', className: 'bg-citron/50 text-slate-800 border-citron' },
}

export function LessonStatusBadge({ status }: { status: LessonStatus }) {
  const badge = BADGES[status]
  return (
    <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${badge.className}`}>
      {badge.label}
    </span>
  )
}
