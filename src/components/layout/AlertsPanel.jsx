import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { formatDistanceToNow } from 'date-fns'
import { Check, X } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import useLockBodyScroll from '../../hooks/useLockBodyScroll'
import { useNotifications } from '../../hooks/useNotifications'
import { REMINDERS, isPerson, sendNudge } from '../../lib/alerts'
import NudgeTask from './NudgeTask'
import SharedDay from './SharedDay'
import { findLink, otherSide } from '../../lib/find'
import YouSaid from './YouSaid'
import PhoneAlerts from './PhoneAlerts'

// People first, then today's reminders, which clear themselves overnight.
export default function AlertsPanel() {
  const { panel, setPanel, ...alerts } = useNotifications()
  return panel ? createPortal(<Panel {...alerts} onClose={() => setPanel(false)} />, document.body) : null
}

function Panel({ people, reminders, count, muted, canChoose, read, mute, share, sharing, onClose }) {
  useLockBodyScroll()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [writing, setWriting] = useState(null)
  const [choosing, setChoosing] = useState(false)
  const [problem, setProblem] = useState('')
  const tryTo = async work => { try { await work(); setProblem('') } catch (e) { setProblem(e.message) } }
  const open = n => tryTo(async () => { if (!n.read) await read([n.id]); if (n.link) { onClose(); navigate(n.link) } else if (n.metadata?.sender_id) setWriting({ id: n.id, text: '' }) })
  const see = n => id => tryTo(async () => { if (!isPerson(n)) await read([n.id]); onClose(); navigate(findLink('/', id)) })
  const reply = n => tryTo(async () => {
    if (!writing.text.trim()) return
    await sendNudge({ from: user.id, to: n.metadata.sender_id, message: writing.text.trim(), about: n.metadata.about, link: otherSide(n.link, user.id), reply: true, replyTo: n.source_id })
    await read([n.id]); setWriting(null)
  })
  return (
    <div className="alerts-back" onClick={onClose}>
      <div className="alerts-panel" role="dialog" aria-modal="true" aria-label="Notifications" onClick={e => e.stopPropagation()}>
        <header><h2>Notifications</h2><button className="btn-icon" aria-label="Close" onClick={onClose}><X size={18} /></button></header>
        {problem && <p role="alert" className="look-problem">{problem}</p>}
        <PhoneAlerts userId={user.id} />
        <section>
          <div className="alerts-title"><h3>From people</h3>{count > 1 && <button onClick={() => tryTo(() => read(people.filter(n => !n.read).map(n => n.id)))}>Mark all as seen</button>}</div>
          {!people.length && <p>Nudges, task requests and comments show here.</p>}
          {people.slice(0, 20).map(n => (
            <article key={n.id} className={n.read ? '' : 'new'}>
              <button onClick={() => open(n)}><b>{n.title}</b>{n.metadata?.reply && <YouSaid alert={n} />}{n.body && <span>{n.body}</span>}<small>{formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}</small></button>
              {!n.read && <NudgeTask alert={n} userId={user.id} onSee={see(n)} />}
              {n.type === 'nudge' && n.metadata?.sender_id && writing?.id !== n.id && <button className="alerts-reply" onClick={() => setWriting({ id: n.id, text: '' })}>Reply</button>}
              {writing?.id === n.id && <form onSubmit={e => { e.preventDefault(); reply(n) }}><input autoFocus aria-label="Your reply" maxLength={300} value={writing.text} onChange={e => setWriting({ id: n.id, text: e.target.value })} placeholder="Write a reply" /><button className="btn btn-sm btn-career" disabled={!writing.text.trim()}>Send</button></form>}
            </article>
          ))}
        </section>
        <section>
          <div className="alerts-title"><h3>Reminders today</h3>{canChoose && <button aria-expanded={choosing} onClick={() => setChoosing(v => !v)}>{choosing ? 'Done' : 'Choose reminders'}</button>}</div>
          {choosing ? <div className="alerts-choose">{Object.entries(REMINDERS).map(([type, label]) => <label key={type}><input type="checkbox" checked={!muted.includes(type)} onChange={e => tryTo(() => mute(type, !e.target.checked))} />{label}</label>)}<SharedDay userId={user.id} sharing={sharing} onShare={(id, on) => tryTo(() => share(id, on))} /></div> : <>
            {!reminders.length && <p>Nothing right now.</p>}
            {reminders.map(n => <article key={n.id} className="quiet"><button onClick={() => open(n)}><b>{n.title}</b>{n.body && <span>{n.body}</span>}</button><NudgeTask alert={n} userId={user.id} onSee={see(n)} /><button className="alerts-tick" aria-label={`Clear ${n.title}`} title="Clear" onClick={() => tryTo(() => read([n.id]))}><Check size={15} /></button></article>)}
          </>}
        </section>
      </div>
    </div>
  )
}
