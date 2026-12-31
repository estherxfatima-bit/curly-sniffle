import { useState, useEffect } from 'react'
import Sidebar from './Sidebar'
import MobileNav from './MobileNav'
import AIPlanningPanel from './AIPlanningPanel'
import AskAlerts from './AskAlerts'
import { useAuth } from '../../hooks/useAuth'
import { EnergyProvider } from '../../hooks/useEnergy'
import { HiddenPagesProvider } from '../../hooks/useHiddenPages'
import AlertPopup from './AlertPopup'
import AlertsPanel from './AlertsPanel'
import Spotlight from './Spotlight'
import { NotificationsProvider } from '../../hooks/useNotifications'
import GlobalSearch from './GlobalSearch'
import NewVersion from './NewVersion'
import WhatsNew from './WhatsNew'
import QuickActionsFab from './QuickActionsFab'
import ActiveTimerBar from '../timer/ActiveTimerBar'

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
    <HiddenPagesProvider userId={user.id}>
    <EnergyProvider userId={user.id}>
    <div className="app-layout">
      {!isMobile && <Sidebar onOpenSearch={() => setShowSearch(true)} />}
      <main className="main-content fade-in">
        {children}
      </main>
      {isMobile && <MobileNav onOpenSearch={() => setShowSearch(true)} />}

      {showSearch && <GlobalSearch onClose={() => setShowSearch(false)} />}

      <ActiveTimerBar isMobile={isMobile} />

      <NewVersion />
      <WhatsNew user={user} />

      {/* AI panel overlay — AIPlanningPanel renders its own backdrop via a portal */}
      {showAI && <AIPlanningPanel onClose={() => setShowAI(false)} />}

      <QuickActionsFab isMobile={isMobile} onToggleAI={() => setShowAI(v => !v)} />

      <Spotlight />
      <AskAlerts userId={user.id} />
      <AlertPopup />
      <AlertsPanel />
    </div>
    </EnergyProvider>
    </HiddenPagesProvider>
    </NotificationsProvider>
  )
}
