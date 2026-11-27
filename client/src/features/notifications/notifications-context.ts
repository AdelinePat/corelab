import { createContext, useContext } from 'react'
import type { AppNotification, ConnectionStatus } from './notification-model'

export type NotificationsValue = {
  items: AppNotification[]
  unreadCount: number
  status: ConnectionStatus
  toasts: AppNotification[]
  markAllRead: () => void
  dismissToast: (id: string) => void
}

export const NotificationsContext = createContext<NotificationsValue | null>(null)

export function useNotifications(): NotificationsValue {
  const value = useContext(NotificationsContext)
  if (!value) throw new Error('useNotifications must be used inside <NotificationsProvider>')
  return value
}
