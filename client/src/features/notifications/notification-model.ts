// Messages the server pushes on /api/ws/notifications (see the back:
// notifications/notification-types.ts). Ephemeral: nothing is stored on the
// server, the list lives in the browser and is empty after a reload.

export type ServerMessage =
  | { type: 'auth.ok' }
  | { type: 'exam.passed' | 'exam.failed'; examId: number; score: number; maxScore: number; passThreshold: number }
  | { type: 'lesson.available'; lessonId: number; courseId: number; title: string }

export type AppNotification = Exclude<ServerMessage, { type: 'auth.ok' }> & {
  id: string
  receivedAt: Date
  read: boolean
}

export type ConnectionStatus = 'connecting' | 'live' | 'offline'

export const CLOSE_UNAUTHORIZED = 4401 // the server refused the token, or it expired
export const MAX_NOTIFICATIONS = 50

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

// the socket gives raw text: keep only the messages we know, with the right fields
export function parseServerMessage(raw: unknown): ServerMessage | null {
  if (typeof raw !== 'string') return null
  let data: Record<string, unknown>
  try {
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null) return null
    data = parsed as Record<string, unknown>
  } catch {
    return null
  }

  switch (data.type) {
    case 'auth.ok':
      return { type: 'auth.ok' }
    case 'exam.passed':
    case 'exam.failed':
      if (![data.examId, data.score, data.maxScore, data.passThreshold].every(isNumber)) return null
      return {
        type: data.type,
        examId: data.examId as number,
        score: data.score as number,
        maxScore: data.maxScore as number,
        passThreshold: data.passThreshold as number,
      }
    case 'lesson.available':
      if (!isNumber(data.lessonId) || !isNumber(data.courseId) || typeof data.title !== 'string') return null
      return { type: 'lesson.available', lessonId: data.lessonId, courseId: data.courseId, title: data.title }
    default:
      return null
  }
}

let counter = 0
export function toAppNotification(message: Exclude<ServerMessage, { type: 'auth.ok' }>, now: Date): AppNotification {
  counter += 1
  return { ...message, id: `${now.getTime()}-${counter}`, receivedAt: now, read: false }
}

// newest first, and never more than MAX_NOTIFICATIONS in memory
export function addNotification(list: AppNotification[], item: AppNotification): AppNotification[] {
  return [item, ...list].slice(0, MAX_NOTIFICATIONS)
}

// wait longer after each failed connection: 1 s, 2 s, 4 s... up to 30 s
export function reconnectDelay(attempt: number): number {
  return Math.min(1000 * 2 ** attempt, 30_000)
}

export function notificationsUrl(location: Pick<Location, 'protocol' | 'host'> = window.location): string {
  const protocol = location.protocol === 'https:' ? 'wss' : 'ws'
  return `${protocol}://${location.host}/api/ws/notifications`
}
