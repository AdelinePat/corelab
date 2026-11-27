import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { getAccessToken, refreshSession } from '@/lib/api-client'
import {
  addNotification,
  CLOSE_UNAUTHORIZED,
  notificationsUrl,
  parseServerMessage,
  reconnectDelay,
  toAppNotification,
  type AppNotification,
  type ConnectionStatus,
} from './notification-model'
import { NotificationsContext, type NotificationsValue } from './notifications-context'

// Keeps ONE WebSocket open while a student is logged in.
// 1. open /api/ws/notifications  2. send { type: "auth", token }  3. receive messages.
// The server closes with 4401 when the token expires (15 min): we refresh the
// token and connect again. Any other close: we retry, waiting longer each time.
export function NotificationsProvider({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const queryClient = useQueryClient()
  const [items, setItems] = useState<AppNotification[]>([])
  const [toasts, setToasts] = useState<AppNotification[]>([])
  const [status, setStatus] = useState<ConnectionStatus>(enabled ? 'connecting' : 'offline')

  useEffect(() => {
    if (!enabled) return
    let socket: WebSocket | null = null
    let stopped = false // set by the cleanup: no reconnection after the page is left
    let attempt = 0
    let refusedInARow = 0 // two 4401 in a row = the server really refuses us: stop
    let retryTimer: number | undefined

    function connect() {
      const token = getAccessToken()
      if (!token || stopped) return
      socket = new WebSocket(notificationsUrl())
      // the token goes in the first message, never in the URL (URLs end up in logs)
      socket.onopen = () => socket?.send(JSON.stringify({ type: 'auth', token }))
      socket.onmessage = (event) => {
        const message = parseServerMessage(event.data)
        if (!message) return
        if (message.type === 'auth.ok') {
          attempt = 0
          refusedInARow = 0
          setStatus('live')
          return
        }
        const notification = toAppNotification(message, new Date())
        setItems((previous) => addNotification(previous, notification))
        if (notification.type === 'lesson.available') {
          setToasts((previous) => [...previous, notification])
          void queryClient.invalidateQueries({ queryKey: ['me'] }) // the course pages show the new lesson
        }
      }
      socket.onclose = (event) => {
        socket = null
        if (stopped) return
        setStatus('connecting')
        if (event.code === CLOSE_UNAUTHORIZED) {
          refusedInARow += 1
          if (refusedInARow >= 2) {
            setStatus('offline')
            return
          }
          // the token expired: a fresh one (shared refresh), then connect again
          refreshSession()
            .then(() => connect())
            .catch(() => setStatus('offline'))
          return
        }
        retryTimer = window.setTimeout(connect, reconnectDelay(attempt))
        attempt += 1
      }
    }

    connect()
    return () => {
      stopped = true
      window.clearTimeout(retryTimer)
      socket?.close()
    }
  }, [enabled, queryClient])

  const markAllRead = useCallback(() => {
    setItems((previous) => previous.map((item) => (item.read ? item : { ...item, read: true })))
  }, [])

  const dismissToast = useCallback((id: string) => {
    setToasts((previous) => previous.filter((toast) => toast.id !== id))
  }, [])

  const value = useMemo<NotificationsValue>(
    () => ({
      items,
      unreadCount: items.filter((item) => !item.read).length,
      status: enabled ? status : 'offline',
      toasts,
      markAllRead,
      dismissToast,
    }),
    [items, status, enabled, toasts, markAllRead, dismissToast],
  )

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>
}
