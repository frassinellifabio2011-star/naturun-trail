import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/archivo/wdth.css'
import '@fontsource-variable/public-sans'
import './index.css'
import App from './App.tsx'
import { isDemo } from './data/store'
import { completeEmailLink } from './lib/auth'

// aperto dal link ricevuto per email: completa l'accesso
if (!isDemo) completeEmailLink().catch(() => alert('Il link non è più valido: chiedine uno nuovo.'))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
