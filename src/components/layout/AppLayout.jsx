import { useState, useEffect } from 'react'
import Sidebar from './Sidebar'
import MobileNav from './MobileNav'
import AIPlanningPanel from './AIPlanningPanel'
import AskAlerts from './AskAlerts'
import { useAuth } from '../../hooks/useAuth'
import AlertPopup from './AlertPopup'
import AlertsPanel from './AlertsPanel'
import Spotlight from './Spotlight'
import { NotificationsProvider } from '../../hooks/useNotifications'
import GlobalSearch from './GlobalSearch'
import NewVersion from './NewVersion'
import QuickCaptureFab from './QuickCaptureFab'
import ActiveTimerBar from '../timer/ActiveTimerBar'
import { Sparkles } from 'lucide-react'

export default function AppLayout({ children }) {
  const [isMobile, setIsMobile] = useState(window.innerWidth < 769)
  const { user } = useAuth()
  const [showAI, setShowAI] = useState(false)
  const [showSearch, setShowSearch] = useState(false)

  useEffect(() => {
    const handler = () => setIsMobile(window.innerWidth < 769)
    window.addEventListener('resize', handler)
    return () => window.removeEventListener('resize', handler)
  }, [])

  useEffect(() => {
    function onKeyDown(e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setShowSearch(v => !v)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <NotificationsProvider>
    <div className="app-layout">
      {!isMobile && <Sidebar onOpenSearch={() => setShowSearch(true)} />}
      <main className="main-content fade-in">
        {children}
      </main>
      {isMobile && <MobileNav onOpenSearch={() => setShowSearch(true)} />}

      {showSearch && <GlobalSearch onClose={() => setShowSearch(false)} />}

      <ActiveTimerBar isMobile={isMobile} />

      <QuickCaptureFab isMobile={isMobile} />

      <NewVersion />

      {/* AI panel overlay — AIPlanningPanel renders its own backdrop via a portal */}
      {showAI && <AIPlanningPanel onClose={() => setShowAI(false)} />}

      {/* Floating AI trigger button */}
      <button
        onClick={() => setShowAI(v => !v)}
        title="AI Planning Panel"
        className="float-btn"
        style={{
          position: 'fixed',
          bottom: isMobile ? 76 : 28,
          right: 24,
          width: 48, height: 48,
          borderRadius: '50%',
          background: 'var(--career)',
          color: '#fff',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 4px 16px rgba(26,79,255,0.35)',
          zIndex: 190,
          transition: 'transform 0.15s, opacity 0.15s',
          transform: showAI ? 'rotate(45deg) scale(0.9)' : 'scale(1)',
        }}
      >
        <Sparkles size={20} />
      </button>
      <Spotlight />
      <AskAlerts userId={user.id} />
      <AlertPopup />
      <AlertsPanel />
    </div>
    </NotificationsProvider>
  )
}
