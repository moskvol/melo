import React, { Suspense, lazy } from 'react'
import ReactDOM from 'react-dom/client'
import { startNative } from './native/runtime'
import { isAndroid } from './native/platform'
import '@fontsource-variable/roboto-flex'
import '@fontsource-variable/material-symbols-rounded'
const App = lazy(() => import('./App'))
import { MotionProvider } from './design/components'
import { applyPalette,validSeed,validMode } from './design/tokens'
import './styles.css'
import './design/expressive.css'
import './native/android.css'

const seed=validSeed(localStorage.getItem('melo-accent')||'')
const mode=validMode(localStorage.getItem('melo-theme')||'system')
applyPalette(seed,mode)
document.documentElement.dataset.motion=localStorage.getItem('melo-motion')||'full'
const kitEnabled=(import.meta.env.DEV||import.meta.env.VITE_UI_KIT==='1')&&new URLSearchParams(location.search).get('ui-kit')==='1'
const Kit=lazy(()=>import('./design/Kit'))
ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><MotionProvider><Suspense fallback={<div className="setup" role="status">Загрузка…</div>}>{kitEnabled?<Kit/>:<App/>}</Suspense></MotionProvider></React.StrictMode>)

if (isAndroid) void startNative().then(() => import('./native/push').then(m => m.initNativePush())).catch(() => { console.warn('Melo native initialization failed'); void import('@capacitor/splash-screen').then(m => m.SplashScreen.hide()) })
