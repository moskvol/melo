import { build } from 'vite'
import { loadEnv } from 'vite'
import { execFileSync } from 'node:child_process'
const env = { ...loadEnv('production', process.cwd(), ''), ...process.env }
if (!env.VITE_SUPABASE_URL?.startsWith('https://') || !env.VITE_SUPABASE_PUBLISHABLE_KEY || env.VITE_SUPABASE_URL.includes('YOUR_PROJECT')) throw new Error('Set real VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.local or environment')
// Native assets must use root paths, never the GitHub Pages subpath or a SW.
process.env.MELO_ANDROID = '1'
process.env.VITE_BASE_PATH = '/'
process.env.VITE_UI_KIT = '0'
execFileSync(process.execPath, ['node_modules/typescript/bin/tsc', '-b'], { stdio: 'inherit' })
await build()
