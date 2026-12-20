import { Tracker } from './state/Tracker'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './styles/base.css'
import App from './App'

createRoot(document.getElementById('root')!).render(<StrictMode><Tracker><App /></Tracker></StrictMode>)

if (import.meta.env.MODE === 'web' && import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(import.meta.env.BASE_URL+'sw.js').catch(console.warn)
  })
}
