import { Link } from 'react-router'
import { Button } from '@/components/Button'
import { formatDateTime, formatPoints } from '@/lib/format'
import type { AppNotification, ConnectionStatus } from './notification-model'
import { useNotifications } from './notifications-context'

const STATUS_TEXT: Record<ConnectionStatus, string> = {
  live: 'Live: new notifications appear here as they happen.',
  connecting: 'Connecting…',
  offline: 'Offline: notifications will not arrive until you reload the page.',
}

function Line({ item }: { item: AppNotification }) {
  if (item.type === 'lesson.available') {
    return (
      <>
        <span className="rounded-full bg-sky/40 px-2 py-0.5 text-xs font-semibold">NEW</span>
        <p className="flex-1">
          A new lesson is available: <span className="font-medium">{item.title}</span>
        </p>
        <Link to={`/courses/${item.courseId}/lessons/${item.lessonId}`} className="text-primary underline">
          Open lesson
        </Link>
      </>
    )
  }
  const passed = item.type === 'exam.passed'
  return (
    <>
      <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${passed ? 'bg-jade/20' : 'bg-tangerine/25'}`}>
        {passed ? 'PASSED' : 'FAILED'}
      </span>
      <p className="flex-1">
        MCQ {passed ? 'passed' : 'not passed yet'}: {formatPoints(item.score, item.maxScore)} correct answers (threshold {item.passThreshold})
      </p>
    </>
  )
}

export function NotificationsPage() {
  const { items, unreadCount, status, markAllRead } = useNotifications()

  return (
    <section className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Notifications</h1>
          <p className="mt-1 text-sm text-slate-600">{STATUS_TEXT[status]}</p>
        </div>
        <Button variant="secondary" className="ml-auto" disabled={unreadCount === 0} onClick={markAllRead}>
          Mark all as read
        </Button>
      </div>

      {items.length === 0 ? (
        <p className="rounded-md border border-slate-200 bg-white p-6 text-slate-600">
          Nothing yet. You will see here the new lessons and your MCQ results while Corelab is open.
        </p>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
          {items.map((item) => (
            <li key={item.id} className={`flex flex-wrap items-center gap-3 p-4 text-sm ${item.read ? '' : 'bg-sky/10'}`}>
              {!item.read && <span className="sr-only">Unread:</span>}
              <Line item={item} />
              <span className="w-full text-xs text-slate-500 sm:w-auto">{formatDateTime(item.receivedAt.toISOString())}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
