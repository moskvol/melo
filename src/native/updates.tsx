import { useEffect, useState } from 'react'
import { App } from '@capacitor/app'
import { isAndroid, MeloNative } from './platform'
import { applyPalette, validMode, validSeed } from '../design/tokens'

export function trustedRelease(value: unknown): value is { tag_name: string; body: string; html_url: string; assets: { name: string; browser_download_url: string }[] } {
  if (!value || typeof value !== 'object') return false
  const r = value as Record<string, unknown>
  return typeof r.tag_name === 'string' && /^android-v\d+\.\d+\.\d+$/.test(r.tag_name) && r.draft === false && r.prerelease === false && typeof r.body === 'string' &&
    typeof r.html_url === 'string' && r.html_url === 'https://github.com/moskvol/melo/releases/tag/' + r.tag_name && Array.isArray(r.assets) && r.assets.some((a: Record<string, unknown>) =>
      a.name === 'Melo-release.apk' && a.browser_download_url === 'https://github.com/moskvol/melo/releases/download/' + r.tag_name + '/Melo-release.apk')
}
export function newerVersion(next: string, current: string) {
  const a = next.replace(/^android-v/, '').split('.').map(Number), b = current.split('.').map(Number)
  if (a.length !== 3 || b.length !== 3 || [...a, ...b].some(n => !Number.isSafeInteger(n) || n < 0)) return false
  for (let i = 0; i < 3; i++) { if (a[i] !== b[i]) return a[i] > b[i] }
  return false
}
export function AndroidSettings() {
  const [info, setInfo] = useState({ version: '', build: '' }), [status, setStatus] = useState(''), [release, setRelease] = useState<{ tag_name: string; body: string; html_url: string } | null>(null), [busy, setBusy] = useState(false)
  const [dynamic, setDynamic] = useState(localStorage.getItem('melo-dynamic-color') === 'true')
  useEffect(() => { if (isAndroid) void App.getInfo().then(setInfo) }, [])
  if (!isAndroid) return null
  async function check() {
    setBusy(true); setStatus(''); setRelease(null)
    try {
      const res = await fetch('https://api.github.com/repos/moskvol/melo/releases?per_page=30', { signal: AbortSignal.timeout(12000), headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' })
      if (!res.ok) throw new Error(res.status === 403 ? 'Лимит GitHub. Повторите позже.' : 'Не удалось проверить релизы')
      const data: unknown = await res.json()
      const candidates = Array.isArray(data) ? data.filter(trustedRelease).filter(r => newerVersion(r.tag_name, info.version)) : []
      candidates.sort((a, b) => newerVersion(a.tag_name, b.tag_name) ? -1 : 1)
      if (candidates[0]) setRelease(candidates[0]); else setStatus('Более новых стабильных Android-релизов нет')
    } catch (e) { setStatus(e instanceof Error ? e.message : 'Проверьте интернет') }
    finally { setBusy(false) }
  }
  async function color(on: boolean) {
    setDynamic(on); localStorage.setItem('melo-dynamic-color', String(on))
    const env = await MeloNative.environment()
    applyPalette(on && env.seed ? env.seed : validSeed(localStorage.getItem('melo-accent') || ''), validMode(localStorage.getItem('melo-theme') || 'system'))
    if (on && !env.seed) setStatus('Системная палитра доступна начиная с Android 12')
  }
  return <section className="melo-tool-card"><h3>Melo Android</h3><p>Expressive Edition · {info.version} ({info.build})</p><label className="toggle-row">Цвета обоев Android<input type="checkbox" checked={dynamic} onChange={e => void color(e.target.checked)} /></label><button className="melo-tool-button" disabled={busy || !info.version} onClick={check}>{busy ? 'Проверяем…' : 'Проверить обновления'}</button>{release && <div><h4>{release.tag_name}</h4><p style={{ whiteSpace: 'pre-wrap' }}>{release.body.slice(0, 10000)}</p><a href={release.html_url} target="_blank" rel="noopener noreferrer">Скачать APK с GitHub Releases</a><button onClick={() => { localStorage.setItem('melo-update-deferred', release.tag_name); setRelease(null); setStatus('Обновление отложено. Проверить снова можно в любое время.') }}>Позже</button></div>}{status && <p role="status">{status}</p>}</section>
}
