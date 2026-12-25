import { useState } from 'react'
import { Hand } from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { sendNudge } from '../../lib/alerts'

const QUICK = ["How's this going?", 'Can you do this today?', "I'm waiting on this"]

// Nudge someone about one thing. One press sends a ready-made message, and it
// says afterwards whether it reached their phone.
export default function Nudge({ to, name = 'them', about, taskId, link, label = 'Nudge' }) {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState('')
  async function send(message) {
    if (!message.trim() || busy) return
    setBusy(true); setSaid('')
    try {
      const { phone } = await sendNudge({ from: user.id, to, message: message.trim(), about, taskId, link })
      setSaid(phone ? `Sent to ${name}'s phone` : `Sent. ${name} will see it in Life OS. Their phone alerts are off.`)
      setOpen(false); setText('')
    } catch (e) { setSaid(e.message) }
    setBusy(false)
  }
  if (!open) return <span className="nudge" onClick={e => e.stopPropagation()}><button type="button" className="nudge-open" onClick={() => { setOpen(true); setSaid('') }}><Hand size={14} /> {label}</button>{said && <small role="status">{said}</small>}</span>
  return (
    <div className="nudge-box" onClick={e => e.stopPropagation()} role="group" aria-label={`Nudge ${name}`}>
      <div>{QUICK.map(q => <button type="button" key={q} disabled={busy} onClick={() => send(q)}>{q}</button>)}</div>
      <div>
        <input aria-label="Your own message" value={text} maxLength={300} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); send(text) } if (e.key === 'Escape') { e.stopPropagation(); setOpen(false) } }} placeholder="Or write your own" />
        <button type="button" className="btn btn-sm btn-career" disabled={busy || !text.trim()} onClick={() => send(text)}>Send</button>
        <button type="button" className="nudge-cancel" onClick={() => setOpen(false)}>Cancel</button>
      </div>
      {said && <small role="alert">{said}</small>}
    </div>
  )
}
