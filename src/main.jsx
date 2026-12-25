import './lib/install'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './looks.css'
import App from './App.jsx'
import { registerServiceWorker } from './lib/pushNotifications.js'

registerServiceWorker()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
