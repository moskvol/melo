import React, { Suspense, lazy } from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { MotionProvider } from './design/components'
import { applyPalette,validSeed,validMode } from './design/tokens'
import './styles.css'
import './design/expressive.css'

const seed=validSeed(localStorage.getItem('melo-accent')||'')
const mode=validMode(localStorage.getItem('melo-theme')||'system')
applyPalette(seed,mode)
document.documentElement.dataset.motion=localStorage.getItem('melo-motion')||'full'
const kitEnabled=(import.meta.env.DEV||import.meta.env.VITE_UI_KIT==='1')&&new URLSearchParams(location.search).get('ui-kit')==='1'
const Kit=lazy(()=>import('./design/Kit'))
ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><MotionProvider><Suspense fallback={<div className="setup" role="status">Загрузка…</div>}>{kitEnabled?<Kit/>:<App/>}</Suspense></MotionProvider></React.StrictMode>)
