import { parseRoute } from '../routes'

export type NativeLink = { kind: 'route'; hash: string } | { kind: 'auth'; params: URLSearchParams }
export function parseNativeLink(raw: string): NativeLink | null {
  if (raw.length > 8192) return null
  try {
    const u = new URL(raw)
    if (u.username || u.password || u.port) return null
    const custom = u.protocol === 'melo:'
    const web = u.protocol === 'https:' && u.hostname === 'moskvol.github.io' && u.pathname === '/melo/'
    const auth = custom && u.hostname === 'auth' && u.pathname === '/callback'
    if (!web && !auth && !(custom && u.hostname === 'open' && (u.pathname === '' || u.pathname === '/'))) return null
    if (auth) {
      const params = new URLSearchParams(u.search || u.hash.slice(1))
      if (params.has('code') || params.has('access_token') && params.has('refresh_token') || params.has('token_hash')) return { kind: 'auth', params }
      return null
    }
    const route = parseRoute(u.hash)
    return route.kind !== 'unknown' && route.kind !== 'auth' ? { kind: 'route', hash: u.hash || '#/chats' } : null
  } catch { return null }
}
