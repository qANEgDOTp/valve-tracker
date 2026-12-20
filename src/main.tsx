import { Tracker } from './state/Tracker'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './styles/base.css'
import App from './App'

if (import.meta.env.MODE === 'web') document.documentElement.classList.add('web-document')

createRoot(document.getElementById('root')!).render(<StrictMode><Tracker><App /></Tracker></StrictMode>)

if (import.meta.env.MODE === 'web' && import.meta.env.PROD && 'serviceWorker' in navigator) {
  let controlled = Boolean(navigator.serviceWorker.controller)
  let reloading = false
  let registration: ServiceWorkerRegistration | undefined
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (controlled && !reloading) {
      reloading = true
      window.location.reload()
    }
    controlled = true
  })
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(import.meta.env.BASE_URL+'sw.js', {updateViaCache:'none'}).then(value => {
      registration = value
      return value.update()
    }).catch(console.warn)
  })
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') registration?.update().catch(console.warn)
  })
}
