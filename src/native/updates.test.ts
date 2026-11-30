import { it, expect } from 'vitest'
import { newerVersion, trustedRelease } from './updates'
it('compares numeric Android versions without downgrades', () => {
  expect(newerVersion('android-v1.10.0', '1.9.9')).toBe(true)
  expect(newerVersion('android-v1.0.0', '1.0.0')).toBe(false)
  expect(newerVersion('android-v0.9.0', '1.0.0')).toBe(false)
  expect(newerVersion('broken', '1.0.0')).toBe(false)
})
it('offers only stable APKs on the exact Melo release origin', () => {
  const r = { tag_name: 'android-v1.1.0', body: 'Изменения', draft: false, prerelease: false, html_url: 'https://github.com/moskvol/melo/releases/tag/android-v1.1.0', assets: [{ name: 'Melo-release.apk', browser_download_url: 'https://github.com/moskvol/melo/releases/download/android-v1.1.0/Melo-release.apk' }] }
  expect(trustedRelease(r)).toBe(true)
  expect(trustedRelease({ ...r, prerelease: true })).toBe(false)
  expect(trustedRelease({ ...r, assets: [{ name: 'Melo-release.apk', browser_download_url: 'https://evil.test/Melo-release.apk' }] })).toBe(false)
})
