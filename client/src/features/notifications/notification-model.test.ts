import { describe, it, expect } from 'vitest'
import {
  addNotification,
  MAX_NOTIFICATIONS,
  notificationsUrl,
  parseServerMessage,
  reconnectDelay,
  toAppNotification,
} from './notification-model'

describe('parseServerMessage', () => {
  it('should read the known messages', () => {
    expect(parseServerMessage('{"type":"auth.ok"}')).toEqual({ type: 'auth.ok' })
    expect(
      parseServerMessage('{"type":"lesson.available","lessonId":3,"courseId":1,"title":"Functions"}'),
    ).toEqual({ type: 'lesson.available', lessonId: 3, courseId: 1, title: 'Functions' })
    expect(
      parseServerMessage('{"type":"exam.failed","examId":1,"score":4,"maxScore":11,"passThreshold":7}'),
    ).toMatchObject({ type: 'exam.failed', score: 4, maxScore: 11 })
  })

  it.each([
    ['not JSON', 'hello'],
    ['an unknown type', '{"type":"something"}'],
    ['a missing field', '{"type":"lesson.available","lessonId":3}'],
    ['a wrong field type', '{"type":"exam.passed","examId":"1","score":1,"maxScore":1,"passThreshold":1}'],
    ['JSON null', 'null'],
  ])('should ignore %s', (_name, raw) => {
    expect(parseServerMessage(raw)).toBeNull()
  })
})

describe('addNotification', () => {
  it('should put the newest first and keep at most MAX_NOTIFICATIONS', () => {
    let list = [] as ReturnType<typeof addNotification>
    for (let i = 0; i < MAX_NOTIFICATIONS + 5; i++) {
      list = addNotification(
        list,
        toAppNotification({ type: 'lesson.available', lessonId: i, courseId: 1, title: `L${i}` }, new Date()),
      )
    }
    expect(list).toHaveLength(MAX_NOTIFICATIONS)
    expect(list[0]).toMatchObject({ lessonId: MAX_NOTIFICATIONS + 4, read: false })
  })
})

describe('reconnectDelay', () => {
  it('should double the wait each time, up to 30 seconds', () => {
    expect([0, 1, 2, 3].map(reconnectDelay)).toEqual([1000, 2000, 4000, 8000])
    expect(reconnectDelay(10)).toBe(30_000)
  })
})

describe('notificationsUrl', () => {
  it('should use ws on http and wss on https, on the same host', () => {
    expect(notificationsUrl({ protocol: 'http:', host: 'localhost:5173' })).toBe('ws://localhost:5173/api/ws/notifications')
    expect(notificationsUrl({ protocol: 'https:', host: 'corelab.fr' })).toBe('wss://corelab.fr/api/ws/notifications')
  })
})
