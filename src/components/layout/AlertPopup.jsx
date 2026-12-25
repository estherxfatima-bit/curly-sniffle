import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { formatDistanceToNow } from 'date-fns'
import { useAuth } from '../../hooks/useAuth'
import { useNotifications } from '../../hooks/useNotifications'
import { sendNudge } from '../../lib/alerts'

// Something a person sent you. It stays on every page until you answer it.
export default function AlertPopup() {
  const { user } = useAuth()
  const { popping, read, later, panel } = useNotifications()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [writing, setWriting] = useState(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  // New requests already have their own box at the top of the dashboard.
  const asksHere = pathname === '/' ? popping.filter(n => !(n.type === 'business_task' && n.link === '/')) : popping
  const n = asksHere[0]
  if (!n || panel) return null

  const nudge = n.type === 'nudge', from = n.metadata?.sender_id, name = n.metadata?.sender_name || 'them', replied = n.metadata?.reply
  const typing = writing?.id === n.id
  async function act(work) {
    setBusy(true); setProblem('')
    try { await work(); setWriting(null) } catch (e) { setProblem(e.message) }
    setBusy(false)
  }
  const answer = message => act(async () => {
    await sendNudge({ from: user.id, to: from, message, about: n.metadata?.about, link: n.link?.startsWith('/business') ? n.link : null, reply: true })
    await read([n.id])
  })
  const go = () => act(async () => { await read([n.id]); navigate(n.link) })
  return (
    <section className="alert-popup" role="alertdialog" aria-label={n.title}>
      <header><h2>{n.title}</h2><small>{formatDistanceToNow(new Date(n.created_at), { addSuffix: true })}{asksHere.length > 1 && `, ${asksHere.length - 1} more waiting`}</small></header>
      {n.body && <p>{n.body}</p>}
      {typing ? (
        <form onSubmit={e => { e.preventDefault(); if (writing.text.trim()) answer(writing.text.trim()) }}>
          <input autoFocus aria-label={`Reply to ${name}`} value={writing.text} maxLength={300} onChange={e => setWriting({ id: n.id, text: e.target.value })} placeholder={`Reply to ${name}`} />
          <button className="btn btn-career" disabled={busy || !writing.text.trim()}>Send</button>
          <button type="button" className="btn btn-ghost" onClick={() => setWriting(null)}>Cancel</button>
        </form>
      ) : (
        <div>
          {nudge && from && !replied && <><button className="btn btn-career" disabled={busy} onClick={() => answer("I'm on it")}>I'm on it</button><button className="btn btn-ghost" disabled={busy} onClick={() => answer("It's done")}>It's done</button></>}
          {(!nudge || replied || !from) && <button className="btn btn-career" disabled={busy} onClick={() => act(() => read([n.id]))}>Got it</button>}
          {nudge && from && <button className="btn btn-ghost" disabled={busy} onClick={() => setWriting({ id: n.id, text: '' })}>Reply</button>}
          {n.link && n.link !== pathname && <button className="btn btn-ghost" disabled={busy} onClick={go}>Open it</button>}
          <button className="alert-later" disabled={busy} onClick={() => act(() => later(n.id))}>In 3 hours</button>
        </div>
      )}
      {problem && <p role="alert" className="look-problem">{problem}</p>}
    </section>
  )
}
