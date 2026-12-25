import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { formatDistanceToNow } from 'date-fns'
import { useAuth } from '../../hooks/useAuth'
import { useNotifications } from '../../hooks/useNotifications'
import { isPerson, sendNudge } from '../../lib/alerts'
import YouSaid from './YouSaid'
import NudgeTask from './NudgeTask'
import { findLink, otherSide } from '../../lib/find'

// Something a person sent you. It stays on every page until you answer it.
export default function AlertPopup() {
  const { user } = useAuth()
  const { list, popping, read, later, panel } = useNotifications()
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  // A reminder tapped on the phone opens here, even though reminders don't pop up by themselves.
  const key = new URLSearchParams(search).get('nudge')
  const tapped = key && list.find(a => a.source_id === key)
  const [writing, setWriting] = useState(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [sent, setSent] = useState('') // who your last reply went to
  useEffect(() => {
    if (!sent) return
    const t = setTimeout(() => setSent(''), 6000)
    return () => clearTimeout(t)
  }, [sent])
  // New requests already have their own box at the top of the dashboard.
  const others = pathname === '/' ? popping.filter(n => !(n.type === 'business_task' && (n.link === '/' || n.link === '/?find=requests'))) : popping
  const asksHere = tapped ? [tapped, ...others.filter(a => a.id !== tapped.id)] : others
  const n = asksHere[0]
  // How many there are in this run, so each one can say "2 of 3".
  const [seen, setSeen] = useState([])
  const waiting = asksHere.map(a => a.id).filter(id => !seen.includes(id))
  if (!n && seen.length) setSeen([])
  else if (waiting.length) setSeen([...seen, ...waiting])
  const total = seen.length
  if (panel) return null
  if (!n) return sent ? <p className="alert-sent" role="status">Sent to {sent}</p> : null

  const nudge = n.type === 'nudge', from = n.metadata?.sender_id, name = n.metadata?.sender_name || 'them', replied = n.metadata?.reply || n.metadata?.plain
  const typing = writing?.id === n.id
  async function act(work) {
    setBusy(true); setProblem('')
    try { await work(); setWriting(null) } catch (e) { setProblem(e.message) }
    setBusy(false)
  }
  const answer = message => act(async () => {
    await sendNudge({ from: user.id, to: from, message, about: n.metadata?.about, link: otherSide(n.link, user.id), reply: true, replyTo: n.source_id })
    await read([n.id])
    setSent(name)
    tidy()
  })
  const tidy = () => tapped && navigate(pathname, { replace: true })
  const go = () => act(async () => { await read([n.id]); navigate(n.link) })
  // A reminder is dealt with once it's on your list. A person still gets an answer.
  const see = id => act(async () => { if (!isPerson(n)) await read([n.id]); navigate(findLink('/', id)) })
  return (
    <section className="alert-popup" role="alertdialog" aria-label={n.title}>
      {total > 1 && <p className="alert-next">Notification {total - asksHere.length + 1} of {total}{sent && <span role="status">Sent to {sent}</span>}</p>}
      <header><h2>{n.title}</h2><small>{formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}</small></header>
      {n.metadata?.reply && <YouSaid key={n.id} alert={n} />}
      {n.body && <p>{n.body}</p>}
      {!typing && <NudgeTask key={`task-${n.id}`} alert={n} userId={user.id} onSee={see} />}
      {typing ? (
        <form onSubmit={e => { e.preventDefault(); if (writing.text.trim()) answer(writing.text.trim()) }}>
          <input autoFocus aria-label={`Reply to ${name}`} value={writing.text} maxLength={300} onChange={e => setWriting({ id: n.id, text: e.target.value })} placeholder={`Reply to ${name}`} />
          <button className="btn btn-career" disabled={busy || !writing.text.trim()}>Send</button>
          <button type="button" className="btn btn-ghost" onClick={() => setWriting(null)}>Cancel</button>
        </form>
      ) : (
        <div>
          {nudge && from && !replied && <><button className="btn btn-career" disabled={busy} onClick={() => answer("I'm on it")}>I'm on it</button><button className="btn btn-ghost" disabled={busy} onClick={() => answer("It's done")}>It's done</button></>}
          {(!nudge || replied || !from) && <button className="btn btn-career" disabled={busy} onClick={() => act(async () => { await read([n.id]); tidy() })}>Got it</button>}
          {nudge && from && <button className="btn btn-ghost" disabled={busy} onClick={() => setWriting({ id: n.id, text: '' })}>Reply</button>}
          {n.link && n.link !== pathname && !n.link.includes('nudge=') && <button className="btn btn-ghost" disabled={busy} onClick={go}>{n.link.includes('find=') || n.link.includes('task=') ? 'Open the task' : 'Open it'}</button>}
          {isPerson(n) && <button className="alert-later" disabled={busy} onClick={() => act(() => later(n.id))}>In 3 hours</button>}
        </div>
      )}
      {problem && <p role="alert" className="look-problem">{problem}</p>}
    </section>
  )
}
