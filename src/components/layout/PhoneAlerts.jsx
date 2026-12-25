import { Share, Smartphone } from 'lucide-react'
import { usePhoneAlerts } from '../../hooks/usePhoneAlerts'

// Turning on alerts for this device. always keeps it visible once it's on.
export default function PhoneAlerts({ userId, always }) {
  const { state, busy, problem, turnOn, turnOff } = usePhoneAlerts(userId)
  if (state === 'checking' || (!always && (state === 'on' || state === 'none'))) return null
  return (
    <div className="phone-alerts">
      <Smartphone size={20} aria-hidden="true" />
      <div>
        {state === 'on' && <><b>Alerts are on for this device</b><p>Nudges and task requests reach you even when Life OS is closed.</p></>}
        {state === 'off' && <><b>Get nudges when Life OS is closed</b><p>Without this, you only see them when you open the app.</p></>}
        {state === 'blocked' && <><b>Alerts are blocked on this device</b><p>Allow notifications for Life OS in your browser or phone settings, then come back.</p></>}
        {state === 'none' && <><b>This browser can't show alerts</b><p>Try Chrome or Safari, or turn them on from your phone.</p></>}
        {state === 'install' && <><b>Get nudges on your iPhone</b><ol><li>In Safari, press Share <Share size={14} aria-hidden="true" /></li><li>Press Add to Home Screen</li><li>Open Life OS from its new icon and sign in</li><li>Come back here and press Turn on</li></ol></>}
        {problem && <p role="alert" className="look-problem">{problem}</p>}
      </div>
      {state === 'off' && <button className="btn btn-sm btn-career" disabled={busy} onClick={turnOn}>{busy ? 'One moment…' : 'Turn on'}</button>}
      {state === 'on' && <button className="btn btn-sm btn-ghost" disabled={busy} onClick={turnOff}>Turn off</button>}
    </div>
  )
}
