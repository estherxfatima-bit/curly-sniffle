import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { formatDistanceToNow } from 'date-fns'
import { useAuth } from '../../hooks/useAuth'
import { useNotifications } from '../../hooks/useNotifications'
import { isPerson, sendNudge } from '../../lib/alerts'
import YouSaid from './YouSaid'
import NudgeTask from './NudgeTask'
import { findLink, otherSide } from '../../lib/find'

// Everything someone sent you, in one list — not one popup you have to clear
// before the next one shows. Each stays on every page until it's answered.
export default function AlertPopup() {
  const { user } = useAuth()
  const { list, popping, read, later, panel } = useNotifications()
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  // A reminder tapped on the phone opens here, even though reminders don't pop up by themselves.
  const key = new URLSearchParams(search).get('nudge')
  const tapped = key && list.find(a => a.source_id === key)
  const [writing, setWriting] = useState(null) // { id, text }
  const [busy, setBusy] = useState(null) // id currently acting on, or null
  const [problem, setProblem] = useState({}) // id -> message
  const [sent, setSent] = useState('') // who your last reply went to
  useEffect(() => {
    if (!sent) return
    const t = setTimeout(() => setSent(''), 6000)
    return () => clearTimeout(t)
  }, [sent])
  // New requests already have their own box at the top of the dashboard.
  const others = pathname === '/' ? popping.filter(n => !(n.type === 'business_task' && (n.link === '/' || n.link === '/?find=requests'))) : popping
  const asksHere = tapped ? [tapped, ...others.filter(a => a.id !== tapped.id)] : others
  if (panel) return null
  if (!asksHere.length) return sent ? <p className="alert-sent" role="status">Sent to {sent}</p> : null

  async function act(id, work) {
    setBusy(id); setProblem(p => ({ ...p, [id]: '' }))
    try { await work(); setWriting(w => (w?.id === id ? null : w)) } catch (e) { setProblem(p => ({ ...p, [id]: e.message })) }
    setBusy(null)
  }
  const tidy = n => { if (n.id === tapped?.id) navigate(pathname, { replace: true }) }
  const answer = (n, message) => act(n.id, async () => {
    await sendNudge({ from: user.id, to: n.metadata?.sender_id, message, about: n.metadata?.about, link: otherSide(n.link, user.id), reply: true, replyTo: n.source_id })
    await read([n.id])
    setSent(n.metadata?.sender_name || 'them')
    tidy(n)
  })
  const go = n => act(n.id, async () => { await read([n.id]); navigate(n.link) })
  // A reminder is dealt with once it's on your list. A person still gets an answer.
  const see = (n, id) => act(n.id, async () => { if (!isPerson(n)) await read([n.id]); navigate(findLink('/', id)) })
  const dismiss = n => act(n.id, async () => { await read([n.id]); tidy(n) })

  return (
    <section className="alert-popup" role="region" aria-label="Notifications">
      {asksHere.length > 1 && <header className="alert-popup-count"><h2>{asksHere.length} notifications</h2>{sent && <span role="status">Sent to {sent}</span>}</header>}
      {asksHere.map(n => {
        const nudge = n.type === 'nudge', from = n.metadata?.sender_id, name = n.metadata?.sender_name || 'them', replied = n.metadata?.reply || n.metadata?.plain
        const typing = writing?.id === n.id, isBusy = busy === n.id
        return (
          <article className="alert-item" key={n.id} role={asksHere.length === 1 ? 'alertdialog' : undefined} aria-label={n.title}>
            <header><h2>{n.title}</h2><small>{formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}</small></header>
            {n.metadata?.reply && <YouSaid alert={n} />}
            {n.body && <p>{n.body}</p>}
            {!typing && <NudgeTask alert={n} userId={user.id} onSee={id => see(n, id)} />}
            {typing ? (
              <form onSubmit={e => { e.preventDefault(); if (writing.text.trim()) answer(n, writing.text.trim()) }}>
                <input autoFocus aria-label={`Reply to ${name}`} value={writing.text} maxLength={300} onChange={e => setWriting({ id: n.id, text: e.target.value })} placeholder={`Reply to ${name}`} />
                <button className="btn btn-career" disabled={isBusy || !writing.text.trim()}>Send</button>
                <button type="button" className="btn btn-ghost" onClick={() => setWriting(null)}>Cancel</button>
              </form>
            ) : (
              <div>
                {nudge && from && !replied && <><button className="btn btn-career" disabled={isBusy} onClick={() => answer(n, "I'm on it")}>I'm on it</button><button className="btn btn-ghost" disabled={isBusy} onClick={() => answer(n, "It's done")}>It's done</button></>}
                {(!nudge || replied || !from) && <button className="btn btn-career" disabled={isBusy} onClick={() => dismiss(n)}>Got it</button>}
                {nudge && from && <button className="btn btn-ghost" disabled={isBusy} onClick={() => setWriting({ id: n.id, text: '' })}>Reply</button>}
                {n.link && n.link !== pathname && !n.link.includes('nudge=') && <button className="btn btn-ghost" disabled={isBusy} onClick={() => go(n)}>{n.link.includes('find=') || n.link.includes('task=') ? 'Open the task' : 'Open it'}</button>}
                {isPerson(n) && <button className="alert-later" disabled={isBusy} onClick={() => act(n.id, () => later(n.id))}>In 3 hours</button>}
              </div>
            )}
            {problem[n.id] && <p role="alert" className="look-problem">{problem[n.id]}</p>}
          </article>
        )
      })}
    </section>
  )
}
