import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import '../../whatsnew.css'
import { useBusinessSpaces } from '../../hooks/useBusinessSpaces'
import { useHiddenPages } from '../../hooks/useHiddenPages'
import { useNotifications } from '../../hooks/useNotifications'
import { useStored } from '../../hooks/useStored'
import { allUpdates, newFor } from '../../lib/whatsNew'

const Items = ({ items, go }) => <ul className="wn-list">{items.map(i => <li key={i.page}><b>{i.page}</b><p>{i.text}</p>{go && <button type="button" onClick={() => go(i.to)}>Have a look<span className="wk-sr"> at {i.page}</span></button>}</li>)}</ul>

// Whether anything's open over the whole page. The edge of the screen is never under this message itself.
function covered() {
  for (let el = document.elementFromPoint(3, window.innerHeight / 2); el && el !== document.body; el = el.parentElement) {
    const r = el.getBoundingClientRect()
    if (getComputedStyle(el).position === 'fixed' && r.width >= window.innerWidth - 20 && r.height >= window.innerHeight - 20) return true
  }
  return false
}

// Once after an update worth knowing about: what's new, and where. It waits
// for anything else that's open, and doesn't come back once it's been read.
export default function WhatsNew({ user }) {
  const { value, save } = useStored(user.id, 'whats-new'), { hidden, ready } = useHiddenPages(), { spaces } = useBusinessSpaces(), { popping, panel } = useNotifications(), navigate = useNavigate(), [clear, setClear] = useState(false), [gone, setGone] = useState(false)
  const seen = value?.[0]?.seen || [], fresh = value && ready ? newFor({ hidden, business: spaces.length > 0 }, seen, user.created_at) : [], waiting = fresh.length > 0 && !gone, quiet = !popping.length && !panel
  // Something can open after this does, like the evening reflection, so keep looking and give way to it.
  useEffect(() => {
    if (!waiting) return
    const t = setInterval(() => setClear(!covered()), 1000)
    return () => clearInterval(t)
  }, [waiting])
  if (!waiting || !quiet || !clear) return null
  const read = () => { setGone(true); save([{ seen: [...new Set([...seen, ...fresh.map(u => u.id)])] }]).catch(() => {}) } // if that didn't save it shows once more, which is fine
  const items = fresh.flatMap(u => u.items)
  return (
    <section className="alert-popup wn" role="dialog" aria-label="What’s new in Life OS">
      <header><h2>What’s new in Life OS</h2></header>
      <Items items={items} go={to => { read(); navigate(to) }} />
      <div><button type="button" className="btn btn-career" onClick={read}>Got it</button><small>You can find this again in Settings.</small></div>
    </section>
  )
}

// The same, kept in Settings.
export function PastUpdates() {
  const { hidden } = useHiddenPages(), { spaces } = useBusinessSpaces(), navigate = useNavigate(), list = allUpdates({ hidden, business: spaces.length > 0 })
  return <div className="card mb-4" id="whats-new"><h3 style={{ fontSize: '0.9rem', marginBottom: 8 }}>What’s new</h3>{list.map((u, i) => <details className="wn-past" key={u.id} open={!i}><summary>{format(parseISO(u.day), 'd MMMM yyyy')}</summary><Items items={u.items} go={navigate} /></details>)}</div>
}
