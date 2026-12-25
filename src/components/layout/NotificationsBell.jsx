import { Bell } from 'lucide-react'
import { useNotifications } from '../../hooks/useNotifications'

export default function NotificationsBell({ variant = 'sidebar' }) {
  const { count, setPanel } = useNotifications()
  return (
    <button className={`bell ${variant} ${count ? 'has' : ''}`} onClick={() => setPanel(true)} aria-label={count ? `Notifications, ${count} waiting for you` : 'Notifications'}>
      <span><Bell size={variant === 'sidebar' ? 14 : 18} />{variant !== 'sidebar' && count > 0 && <b>{count}</b>}</span>
      {variant === 'sidebar' ? 'Notifications' : 'Alerts'}
      {variant === 'sidebar' && count > 0 && <b>{count}</b>}
    </button>
  )
}
