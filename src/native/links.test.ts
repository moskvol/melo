import { describe, it, expect } from 'vitest'
import { parseNativeLink } from './links'
describe('Android links trust boundary', () => {
  it('accepts Melo hash routes and PKCE callback', () => {
    expect(parseNativeLink('melo://open/#/settings')).toEqual({ kind: 'route', hash: '#/settings' })
    expect(parseNativeLink('https://moskvol.github.io/melo/#/chats')?.kind).toBe('route')
    expect(parseNativeLink('melo://auth/callback?code=pkce-code')?.kind).toBe('auth')
  })
  it('rejects hostile origins, credentials, ports, paths and malformed parameters', () => {
    for (const link of ['https://moskvol.github.io.evil.test/melo/#/chats', 'https://moskvol.github.io/other/#/chats', 'https://evil.test/#/chats', 'melo://evil/#/chats', 'melo://auth/callback?next=https://evil.test', 'https://user:pass@moskvol.github.io/melo/', 'https://moskvol.github.io:8443/melo/', 'melo://open/#/chat/not-an-id', 'javascript:alert(1)', 'melo://open/#access_token=abc', 'melo://open/' + 'x'.repeat(8192)]) expect(parseNativeLink(link)).toBeNull()
  })
})
