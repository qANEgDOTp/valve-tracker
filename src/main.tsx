import { Tracker } from './state/Tracker'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import './styles/base.css'
import App from './App'

createRoot(document.getElementById('root')!).render(<StrictMode><Tracker><App /></Tracker></StrictMode>)
