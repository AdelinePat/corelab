import { useEffect } from 'react'
import { Link } from 'react-router'
import type { AppNotification } from './notification-model'
import { useNotifications } from './notifications-context'

const TOAST_DURATION_MS = 8000

function Toast({ toast, dismiss }: { toast: AppNotification; dismiss: (id: string) => void }) {
  // close by itself after a few seconds
  useEffect(() => {
    const timer = window.setTimeout(() => dismiss(toast.id), TOAST_DURATION_MS)
    return () => window.clearTimeout(timer)
  }, [dismiss, toast.id])
  const onClose = () => dismiss(toast.id)

  if (toast.type !== 'lesson.available') return null
  return (
    <div className="flex items-start gap-3 rounded-lg border border-primary bg-white p-4 shadow-lg">
      <span className="rounded-full bg-sky/40 px-2 py-0.5 text-xs font-semibold">NEW</span>
      <div className="flex-1 text-sm">
        <p className="font-medium">A new lesson is available: {toast.title}</p>
        <Link to={`/courses/${toast.courseId}/lessons/${toast.lessonId}`} onClick={onClose} className="text-primary underline">
          Open lesson
        </Link>
      </div>
      <button type="button" onClick={onClose} aria-label="Close" className="px-1 text-slate-500 hover:text-slate-900">
        ×
      </button>
    </div>
  )
}

// the pop-ups in the top right corner, on every page
export function Toaster() {
  const { toasts, dismissToast } = useNotifications()
  return (
    // aria-live: screen readers announce a new toast without moving the focus
    <div aria-live="polite" className="fixed right-4 top-20 z-50 flex w-80 flex-col gap-3">
      {toasts.map((toast) => (
        <Toast key={toast.id} toast={toast} dismiss={dismissToast} />
      ))}
    </div>
  )
}
