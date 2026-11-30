import { useEffect, useState } from 'react'
import { PushNotifications } from '@capacitor/push-notifications'
import { App } from '@capacitor/app'
import { db } from '../lib'
import { MeloNative, authStorage } from './platform'
import { chatHash } from '../routes'

const tokenKey = 'sb-melo-fcm'
let listeners: Promise<void> | undefined
let token = ''
let pending: { resolve: () => void; reject: (e: Error) => void } | undefined
async function bind(value: string) {
  if (!db || localStorage.getItem('melo-fcm-enabled') !== 'true') return
  const { data: { session } } = await db.auth.getSession()
  if (!session) return
  const { error } = await db.rpc('melo_fcm_register', { p_token: value })
  if (error) throw error
}
export async function initNativePush() {
  return listeners ??= (async () => {
    if (!(await MeloNative.environment()).firebase) return
    token = await authStorage.getItem(tokenKey) || ''
    await PushNotifications.addListener('registration', async ({ value }) => {
      try { token = value; await authStorage.setItem(tokenKey, value); await bind(value); pending?.resolve() }
      catch { pending?.reject(new Error('Не удалось привязать push к сессии. Проверьте серверную настройку FCM.')) }
    })
    await PushNotifications.addListener('registrationError', () => pending?.reject(new Error('FCM недоступен на устройстве')))
    await PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
      const id = notification.data?.conversation_id
      if (typeof id === 'string' && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) location.hash = chatHash(id)
    })
    db?.auth.onAuthStateChange(event => {
      // Supabase callbacks must not await another auth call under its lock.
      if (event === 'SIGNED_OUT') { localStorage.removeItem('melo-fcm-enabled'); void PushNotifications.unregister().catch(() => {}); void authStorage.removeItem(tokenKey); token = '' }
      else if (event === 'SIGNED_IN' || event === 'MFA_CHALLENGE_VERIFIED' || event === 'TOKEN_REFRESHED') setTimeout(() => { if (token) void bind(token).catch(() => {}) }, 0)
    })
    const refresh = async () => {
      if (localStorage.getItem('melo-fcm-enabled') === 'true' && (await PushNotifications.checkPermissions()).receive === 'granted') await PushNotifications.register()
    }
    await App.addListener('appStateChange', e => { if (e.isActive) void refresh().catch(() => {}) })
    await refresh()
  })()
}
export async function disableNativePush() {
  token ||= await authStorage.getItem(tokenKey) || ''
  if (db && token) {
    const { error } = await db.rpc('melo_fcm_unregister', { p_token: token })
    if (error) throw error
  }
  localStorage.removeItem('melo-fcm-enabled')
  if ((await MeloNative.environment()).firebase) await PushNotifications.unregister()
  await PushNotifications.removeAllDeliveredNotifications()
  await authStorage.removeItem(tokenKey); token = ''
}
export function NativePushSettings() {
  const [enabled, setEnabled] = useState(false), [busy, setBusy] = useState(false), [status, setStatus] = useState('')
  useEffect(() => { let live = true; void (async () => {
    await initNativePush()
    const saved = await authStorage.getItem(tokenKey)
    if (saved && db) { const r = await db.rpc('melo_fcm_registered', { p_token: saved }); if (live) setEnabled(!r.error && r.data === true && (await PushNotifications.checkPermissions()).receive === 'granted') }
  })().catch(() => { if (live) setStatus('FCM ещё не настроен') }); return () => { live = false } }, [])
  async function toggle() {
    setBusy(true); setStatus('')
    try {
      if (enabled) { await disableNativePush(); setEnabled(false); return }
      if (!(await MeloNative.environment()).firebase) throw new Error('Добавьте настоящий google-services.json и пересоберите APK. Инструкция — ANDROID.md.')
      await initNativePush()
      if ((await PushNotifications.requestPermissions()).receive !== 'granted') throw new Error('Разрешите уведомления в настройках Android')
      await PushNotifications.createChannel({ id: 'melo_messages', name: 'Сообщения Melo', description: 'Новые сообщения без текста переписки', importance: 4, visibility: -1, vibration: true, sound: 'default' })
      localStorage.setItem('melo-fcm-enabled', 'true')
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => { pending = undefined; reject(new Error('FCM не ответил. Повторите подключение.')) }, 20000)
        pending = { resolve: () => { clearTimeout(timer); pending = undefined; resolve() }, reject: e => { clearTimeout(timer); pending = undefined; reject(e) } }
        void PushNotifications.register().catch(e => pending?.reject(e))
      })
      setEnabled(true); setStatus('Уведомления подключены к текущей сессии')
    } catch (e) { setStatus(e instanceof Error ? e.message : 'Ошибка уведомлений') }
    finally { setBusy(false) }
  }
  return <section className="melo-tool-card"><h3>Уведомления Android</h3><p>Новые сообщения при закрытом приложении. Текст переписки скрыт.</p><button className="melo-tool-button" disabled={busy} onClick={toggle}>{busy ? 'Подключение…' : enabled ? 'Отключить на устройстве' : 'Включить уведомления'}</button><button className="melo-tool-button" onClick={() => void MeloNative.notificationSettings()}>Звук и вибрация в Android</button><small>{enabled ? 'Включены' : 'Выключены'} · Android ограничивает доставку после принудительной остановки</small>{status && <p role="status">{status}</p>}</section>
}
