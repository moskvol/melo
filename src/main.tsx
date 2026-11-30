import React from 'react'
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
ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><MotionProvider><App /></MotionProvider></React.StrictMode>)
