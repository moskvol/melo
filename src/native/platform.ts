import { Capacitor, registerPlugin } from '@capacitor/core'

export const isAndroid = Capacitor.getPlatform() === 'android'
export const publicBase = isAndroid ? 'https://moskvol.github.io/melo/' : (typeof location === 'undefined' ? '' : location.origin) + import.meta.env.BASE_URL
export const authRedirect = () => isAndroid ? 'melo://auth/callback' : location.href.split('#')[0]
export let recoveryPending = false
export function markRecoveryPending(value: boolean) { recoveryPending = value }
export const MeloNative = registerPlugin<{
  get(options: { key: string }): Promise<{ value: string | null }>
  set(options: { key: string; value: string }): Promise<void>
  remove(options: { key: string }): Promise<void>
  environment(): Promise<{ seed: string | null; reducedMotion: boolean; firebase: boolean }>
  microphone(): Promise<void>
  notificationSettings(): Promise<void>
}>('MeloNative')

// Supabase supports asynchronous storage. No plaintext fallback on Android.
export const authStorage = {
  async getItem(key: string) { return (await MeloNative.get({ key })).value },
  async setItem(key: string, value: string) { await MeloNative.set({ key, value }) },
  async removeItem(key: string) { await MeloNative.remove({ key }) },
}
