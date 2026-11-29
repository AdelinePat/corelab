import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ApiError, apiRequest, setAccessToken, setSessionExpiredHandler } from './api-client'

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const SESSION = {
  accessToken: 'new-token',
  user: { id: 5, firstname: 'Alice', lastname: 'Smith', email: 'a@b.com', role: 'student', mustChangePassword: false },
}

// the Authorization header of the n-th fetch call
function authHeaderOfCall(fetchMock: ReturnType<typeof vi.fn>, n: number): string | undefined {
  const init = fetchMock.mock.calls[n][1] as RequestInit
  return (init.headers as Record<string, string>).Authorization
}

describe('apiRequest', () => {
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    setAccessToken('old-token')
    setSessionExpiredHandler(() => {})
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('should send the access token and return the JSON body', async () => {
    // Arrange
    fetchMock.mockResolvedValueOnce(jsonResponse(200, [{ id: 1 }]))

    // Act
    const result = await apiRequest('/api/me/courses')

    // Assert
    expect(authHeaderOfCall(fetchMock, 0)).toBe('Bearer old-token')
    expect(result).toEqual([{ id: 1 }])
  })

  it('should send a JSON body with the right Content-Type', async () => {
    // Arrange
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }))

    // Act
    const result = await apiRequest('/api/classes/1/members', { method: 'POST', json: { userIds: [5] } })

    // Assert
    const init = fetchMock.mock.calls[0][1] as RequestInit
    expect(init.method).toBe('POST')
    expect(init.body).toBe(JSON.stringify({ userIds: [5] }))
    expect((init.headers as Record<string, string>)['Content-Type']).toBe('application/json')
    expect(result).toBeUndefined() // 204: no body
  })

  it('should refresh once and retry once with the new token after a 401', async () => {
    // Arrange: expired token → refresh → retry succeeds
    fetchMock
      .mockResolvedValueOnce(jsonResponse(401, { message: 'Invalid or missing token' }))
      .mockResolvedValueOnce(jsonResponse(200, SESSION))
      .mockResolvedValueOnce(jsonResponse(200, { ok: true }))

    // Act
    const result = await apiRequest('/api/me/progress')

    // Assert
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(fetchMock.mock.calls[1][0]).toBe('/api/auth/refresh')
    expect(authHeaderOfCall(fetchMock, 2)).toBe('Bearer new-token')
    expect(result).toEqual({ ok: true })
  })

  it('should share ONE refresh between requests that fail at the same time', async () => {
    // Arrange: two requests get 401, one refresh, two retries
    fetchMock.mockImplementation((path: string) => {
      if (path === '/api/auth/refresh') return Promise.resolve(jsonResponse(200, SESSION))
      const init = fetchMock.mock.calls.at(-1)?.[1] as RequestInit
      const auth = (init.headers as Record<string, string>).Authorization
      return Promise.resolve(
        auth === 'Bearer new-token' ? jsonResponse(200, { path }) : jsonResponse(401, { message: 'expired' }),
      )
    })

    // Act
    await Promise.all([apiRequest('/api/me/courses'), apiRequest('/api/me/progress')])

    // Assert: the refresh token can be used only once, so only one refresh call
    const refreshCalls = fetchMock.mock.calls.filter(([path]) => path === '/api/auth/refresh')
    expect(refreshCalls).toHaveLength(1)
  })

  it('should never refresh when the login itself answers 401', async () => {
    // Arrange
    fetchMock.mockResolvedValueOnce(jsonResponse(401, { code: 'UNAUTHORIZED', message: 'Invalid email or password' }))

    // Act
    const error = await apiRequest('/api/auth/login', { method: 'POST', json: {} }).catch((e: unknown) => e)

    // Assert: a wrong password must not loop on refresh
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(error).toBeInstanceOf(ApiError)
    expect((error as ApiError).message).toBe('Invalid email or password')
  })

  it('should call the session expired handler when the refresh fails too', async () => {
    // Arrange
    const onExpired = vi.fn()
    setSessionExpiredHandler(onExpired)
    fetchMock
      .mockResolvedValueOnce(jsonResponse(401, { message: 'expired' }))
      .mockResolvedValueOnce(jsonResponse(401, { message: 'Invalid refresh token' }))

    // Act
    const error = await apiRequest('/api/me/courses').catch((e: unknown) => e)

    // Assert
    expect(onExpired).toHaveBeenCalledOnce()
    expect(error).toBeInstanceOf(ApiError)
  })

  it('should turn an error answer into an ApiError with code, message and details', async () => {
    // Arrange
    fetchMock.mockResolvedValueOnce(
      jsonResponse(422, {
        code: 'VALIDATION_FAILED',
        message: 'Password is too weak',
        details: ['at least one digit'],
      }),
    )

    // Act
    const error = (await apiRequest('/api/auth/change-password', { method: 'POST', json: {} }).catch(
      (e: unknown) => e,
    )) as ApiError

    // Assert
    expect(error.status).toBe(422)
    expect(error.code).toBe('VALIDATION_FAILED')
    expect(error.message).toBe('Password is too weak')
    expect(error.details).toEqual(['at least one digit'])
  })
})
