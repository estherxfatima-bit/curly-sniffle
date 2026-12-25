import { useState } from 'react'
import { usePhoneAlerts } from '../../hooks/usePhoneAlerts'
import { isInstalled } from '../../lib/install'

const KEY = 'lifeos-asked-alerts'
const asked = () => { try { return localStorage.getItem(KEY) } catch { return null } }
const remember = () => { try { localStorage.setItem(KEY, '1') } catch { /* it just asks again next time */ } }

// The first time Life OS opens from its own icon, alerts are one press away.
export default function AskAlerts({ userId }) {
  const { state, busy, problem, turnOn } = usePhoneAlerts(userId)
  const [gone, setGone] = useState(() => !isInstalled() || !!asked())
  if (gone || state !== 'off') return null
  const close = () => { remember(); setGone(true) }
  return (
    <section className="ask-alerts" role="dialog" aria-label="Turn on alerts">
      <h2>Turn on alerts?</h2>
      <p>Nudges and reminders reach you when Life OS is closed. You choose which ones.</p>
      {problem && <p role="alert" className="look-problem">{problem}</p>}
      <div><button className="btn btn-career" disabled={busy} onClick={turnOn}>{busy ? 'One moment…' : 'Turn on'}</button><button className="btn btn-ghost" onClick={close}>Not now</button></div>
    </section>
  )
}
