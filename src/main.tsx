import React, { Suspense, lazy, useState, useEffect } from 'react'
import ReactDOM from 'react-dom/client'
import Landing from './Landing'
import { isLandingLocation } from './routes'
const App=lazy(()=>import('./App'))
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
function Entry(){const [landing,setLanding]=useState(()=>isLandingLocation(location.hash,location.search));useEffect(()=>{const sync=()=>{setLanding(isLandingLocation(location.hash,location.search));if(isLandingLocation(location.hash,location.search))window.scrollTo(0,0)};window.addEventListener('hashchange',sync);window.addEventListener('popstate',sync);return()=>{window.removeEventListener('hashchange',sync);window.removeEventListener('popstate',sync)}},[]);return kitEnabled?<Kit/>:landing?<Landing/>:<App/>}
ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><MotionProvider><Suspense fallback={<div className="setup" role="status">Загрузка…</div>}><Entry/></Suspense></MotionProvider></React.StrictMode>)
