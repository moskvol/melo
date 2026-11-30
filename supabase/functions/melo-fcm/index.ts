import { createClient } from 'npm:@supabase/supabase-js@2.81.1'

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } })
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
const encode = (v: unknown) => b64(new TextEncoder().encode(JSON.stringify(v)))
let cached: { token: string; expires: number } | undefined
async function accessToken(account: { client_email: string; private_key: string }) {
  if (cached && cached.expires > Date.now() + 60000) return cached.token
  const now = Math.floor(Date.now() / 1000)
  const unsigned = encode({ alg: 'RS256', typ: 'JWT' }) + '.' + encode({ iss: account.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })
  const raw = account.private_key.replace(/-----[^-]+-----|\s/g, '')
  const key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(raw), c => c.charCodeAt(0)), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned))
  const res = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: unsigned + '.' + b64(new Uint8Array(signature)) }), signal: AbortSignal.timeout(10000) })
  if (!res.ok) throw new Error('OAuth failed')
  const data = await res.json()
  if (typeof data.access_token !== 'string') throw new Error('OAuth response invalid')
  cached = { token: data.access_token, expires: Date.now() + Number(data.expires_in || 3600) * 1000 }
  return cached.token
}
function same(a: string, b: string) { if (a.length !== b.length) return false; let diff = 0; for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i); return diff === 0 }
type Job = { job_id: string; token: string; conversation_id: string }
Deno.serve(async req => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)
  const provided = req.headers.get('x-melo-worker-key') || ''
  if (provided.length !== 64) return json({ error: 'Unauthorized' }, 401)
  try {
    const cfg = await admin.rpc('melo_push_worker_config')
    if (cfg.error || typeof cfg.data?.worker !== 'string' || !same(provided, cfg.data.worker)) return json({ error: 'Unauthorized' }, 401)
    const raw = Deno.env.get('FCM_SERVICE_ACCOUNT')
    if (!raw) return json({ error: 'FCM is not configured' }, 503)
    const account = JSON.parse(raw)
    if (!/^[a-z][a-z0-9-]{4,62}$/.test(account.project_id) || typeof account.client_email !== 'string' || typeof account.private_key !== 'string') return json({ error: 'Invalid FCM configuration' }, 503)
    const oauth = await accessToken(account)
    const claim = await admin.rpc('melo_fcm_claim')
    if (claim.error) throw claim.error
    const jobs = (claim.data || []) as Job[]
    const send = async (job: Job) => {
      let outcome = 'retry'
      try {
        const res = await fetch(`https://fcm.googleapis.com/v1/projects/${account.project_id}/messages:send`, {
          method: 'POST', headers: { Authorization: `Bearer ${oauth}`, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(8000),
          body: JSON.stringify({ message: { token: job.token,
            notification: { title: 'Melo', body: 'Новое сообщение. Откройте Melo.' },
            data: { conversation_id: job.conversation_id },
            android: { priority: 'high', ttl: '120s', notification: { channel_id: 'melo_messages', icon: 'ic_notification', visibility: 'PRIVATE', tag: job.conversation_id } }
          } })
        })
        if (res.ok) outcome = 'sent'
        else {
          const result = await res.json().catch(() => ({}))
          const codes = (result.error?.details || []).map((v: { errorCode?: string }) => v.errorCode)
          if (codes.includes('UNREGISTERED')) outcome = 'expired'
          // Configuration errors retry, never delete valid device tokens.
          else if (codes.includes('INVALID_ARGUMENT')) outcome = 'invalid'
        }
      } catch { /* Retry after a bounded delay. Do not log device tokens. */ }
      const done = await admin.rpc('melo_fcm_finish', { job: job.job_id, outcome })
      if (done.error) console.error('FCM completion failed')
    }
    for (let i = 0; i < jobs.length; i += 6) await Promise.all(jobs.slice(i, i + 6).map(send))
    return json({ processed: jobs.length })
  } catch { console.error('Melo FCM dispatch failed'); return json({ error: 'FCM temporarily unavailable' }, 503) }
})
