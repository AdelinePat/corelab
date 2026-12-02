// The email link is ".../set-password#token=<64 hex>". The token is in the fragment (#):
// the browser never sends it to a server, so it stays out of logs.

const TOKEN_PATTERN = /^[a-f0-9]{64}$/

// "#token=abc…" → the token, null when the link is cut or changed
export function readTokenFromHash(hash: string): string | null {
  const params = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash)
  const token = params.get('token')
  return token !== null && TOKEN_PATTERN.test(token) ? token : null
}
