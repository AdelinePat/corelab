// The ONE place that talks to the server. Every feature calls apiRequest(),
// never fetch() directly, so the token and the refresh are handled here only.

import type { Session } from '@/types/auth'

// What the server sends back on an error: { code, message, details }
export class ApiError extends Error {
  readonly status: number
  readonly code: string | undefined
  readonly details: unknown

  constructor(status: number, message: string, code?: string, details?: unknown) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.details = details
  }
}

// The access token lives in memory only (a module variable), NEVER in
// localStorage: a malicious script could read localStorage.
// The refresh token is in an httpOnly cookie that JavaScript cannot read at all.
let accessToken: string | null = null

export function setAccessToken(token: string | null): void {
  accessToken = token
}

// only for the notifications WebSocket, which sends the token in its first message
export function getAccessToken(): string | null {
  return accessToken
}

// Called when the session cannot be refreshed any more (set by AuthProvider)
let onSessionExpired: () => void = () => {}

export function setSessionExpiredHandler(handler: () => void): void {
  onSessionExpired = handler
}

async function readBody(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined
  const type = response.headers.get('content-type') ?? ''
  if (type.includes('application/json')) return response.json()
  return undefined
}

function toApiError(response: Response, body: unknown): ApiError {
  const data = (body ?? {}) as { code?: string; message?: string; details?: unknown }
  return new ApiError(
    response.status,
    data.message ?? `Request failed (${response.status})`,
    data.code,
    data.details,
  )
}

// The refresh token works only once (the server rotates it). If two requests
// fail with 401 at the same moment, they must share ONE refresh call,
// otherwise the second one sends an already-used token and the user is logged out.
let refreshing: Promise<Session> | null = null

async function callRefresh(): Promise<Session> {
  const response = await fetch('/api/auth/refresh', { method: 'POST' }) // the cookie goes along by itself
  const body = await readBody(response)
  if (!response.ok) throw toApiError(response, body)
  const session = body as Session
  accessToken = session.accessToken
  return session
}

export function refreshSession(): Promise<Session> {
  refreshing ??= callRefresh().finally(() => {
    refreshing = null
  })
  return refreshing
}

export type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
  json?: unknown // sent as JSON
  formData?: FormData // sent as multipart (file imports)
}

async function send(path: string, options: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = {}
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`

  let body: BodyInit | undefined
  if (options.formData) {
    body = options.formData // the browser sets the multipart Content-Type itself
  } else if (options.json !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(options.json)
  }

  return fetch(path, { method: options.method ?? 'GET', headers, body })
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  let response = await send(path, options)

  // 401 = the access token expired (15 min): refresh once, then retry once.
  // Never on /api/auth/ routes: a 401 on login just means "wrong password".
  if (response.status === 401 && !path.startsWith('/api/auth/')) {
    try {
      await refreshSession()
    } catch (error) {
      accessToken = null
      onSessionExpired()
      throw error
    }
    response = await send(path, options)
  }

  const body = await readBody(response)
  if (!response.ok) throw toApiError(response, body)
  return body as T
}
