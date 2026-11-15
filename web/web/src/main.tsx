import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './design/ios.css'
import { ErrorBoundary } from './layouts/ErrorBoundary'
import { installGlobalHandlers, log } from './lib/log'

installGlobalHandlers()
log.info('app', 'start', { ua: navigator.userAgent, w: window.innerWidth, h: window.innerHeight })

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary><App /></ErrorBoundary>
  </StrictMode>,
)
