export function ProgressBar({ percent, label }: { percent: number | null; label: string }) {
  const value = percent ?? 0
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      className="h-2 w-full overflow-hidden rounded-full bg-slate-200"
    >
      <div className="h-full rounded-full bg-jade" style={{ width: `${value}%` }} />
    </div>
  )
}
