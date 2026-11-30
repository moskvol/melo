import { App } from '@capacitor/app'
import { Network } from '@capacitor/network'
import { SplashScreen } from '@capacitor/splash-screen'
import { Haptics, ImpactStyle } from '@capacitor/haptics'
import { SystemBars, SystemBarsStyle } from '@capacitor/core'
import { db } from '../lib'
import { applyPalette, validMode, validSeed } from '../design/tokens'
import { isAndroid, MeloNative, markRecoveryPending } from './platform'
import { parseNativeLink } from './links'

async function openLink(raw: string) {
  const link = parseNativeLink(raw)
  if (!link) return
  if (link.kind === 'route') { location.hash = link.hash; return }
  if (!db) return
  const p = link.params
  try {
    let error
    if (p.has('code')) ({ error } = await db.auth.exchangeCodeForSession(p.get('code')!))
    else if (p.has('token_hash')) {
      const type = p.get('type')
      if (type !== 'recovery' && type !== 'signup' && type !== 'email' && type !== 'invite' && type !== 'email_change') return
      ;({ error } = await db.auth.verifyOtp({ token_hash: p.get('token_hash')!, type }))
    } else ({ error } = await db.auth.setSession({ access_token: p.get('access_token')!, refresh_token: p.get('refresh_token')! }))
    if (error) throw error
    if (p.get('type') === 'recovery') { markRecoveryPending(true); window.dispatchEvent(new Event('melo-password-recovery')) }
  } catch { window.dispatchEvent(new CustomEvent('melo-native-error', { detail: 'Ссылка входа недействительна или устарела. Запросите новую.' })) }
}

export async function startNative() {
  if (!isAndroid) return
  document.documentElement.classList.add('melo-android')
  db?.auth.onAuthStateChange(event => {
    if (event === 'PASSWORD_RECOVERY') { markRecoveryPending(true); window.dispatchEvent(new Event('melo-password-recovery')) }
    if (event === 'SIGNED_OUT') markRecoveryPending(false)
  })
  // Register once outside React StrictMode; background events don't create channels.
  const resume = async () => {
    const env = await MeloNative.environment()
    document.documentElement.dataset.dynamicSeed = env.seed || ''
    document.documentElement.dataset.systemMotion = env.reducedMotion ? 'reduced' : 'full'
    const seed = localStorage.getItem('melo-dynamic-color') === 'true' && env.seed ? env.seed : validSeed(localStorage.getItem('melo-accent') || '')
    applyPalette(seed, validMode(localStorage.getItem('melo-theme') || 'system'))
    if (db) { db.auth.startAutoRefresh(); db.realtime.connect() }
    window.dispatchEvent(new Event('melo-resume'))
  }
  await App.addListener('appUrlOpen', e => { void openLink(e.url) })
  await App.addListener('appStateChange', ({ isActive }) => {
    document.documentElement.dataset.background = String(!isActive)
    if (isActive) void resume().catch(report)
    else { db?.auth.stopAutoRefresh(); db?.realtime.disconnect(); window.dispatchEvent(new Event('melo-background')) }
  })
  await App.addListener('backButton', () => {
    const e = new Event('melo-back', { cancelable: true })
    if (window.dispatchEvent(e)) void App.minimizeApp()
  })
  const network = (connected: boolean) => window.dispatchEvent(new Event(connected ? 'online' : 'offline'))
  await Network.addListener('networkStatusChange', s => { network(s.connected); if (s.connected && document.visibilityState === 'visible') void resume().catch(report) })
  network((await Network.getStatus()).connected)
  const syncBars = () => { void SystemBars.setStyle({ style: document.documentElement.dataset.colorMode === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(report) }
  new MutationObserver(syncBars).observe(document.documentElement, { attributes: true, attributeFilter: ['data-color-mode'] })
  syncBars()
  await resume()
  const launch = await App.getLaunchUrl()
  requestAnimationFrame(() => { void SplashScreen.hide() })
  if (launch?.url) await openLink(launch.url)
}
function report() { console.warn('Melo: native service unavailable') }
export function haptic() { if (isAndroid) void Haptics.impact({ style: ImpactStyle.Light }).catch(report) }
