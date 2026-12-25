import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { format, isToday, isYesterday } from 'date-fns'
import { sendNudge } from '../../lib/alerts'
import { otherSide } from '../../lib/find'

const when = d => (isToday(d) ? format(d, 'HH:mm') : isYesterday(d) ? 'Yesterday' : format(d, 'd MMM'))

// Nudges and replies between two people, in one place. goal narrows it to one
// goal: { about, link, ids }, where ids are the goal and its steps.
export default function Thread({ me, partner, name, messages, goal, onSent }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const list = useRef(null)
  const shown = goal ? messages.filter(m => goal.ids.some(id => m.link?.includes(id))) : messages.slice(-30)
  const last = shown.at(-1)?.id
  useEffect(() => { if (list.current) list.current.scrollTop = list.current.scrollHeight }, [last])
  async function send(e) {
    e.preventDefault()
    if (!text.trim() || busy) return
    setBusy(true); setProblem('')
    try { await sendNudge({ from: me, to: partner, message: text.trim(), about: goal?.about, link: goal?.link || `/partners/${me}`, plain: true }); setText(''); await onSent() } catch (x) { setProblem(x.message) }
    setBusy(false)
  }
  return (
    <div className="pt-thread">
      <div ref={list}>
        {!shown.length && <p className="pt-quiet">{goal ? 'Nothing said about this goal yet.' : `Nudges and messages with ${name} show here.`}</p>}
        {shown.map(m => {
          const mine = m.user_id === me, link = mine ? otherSide(m.link, partner) : m.link
          return (
            <div key={m.id} className={`pt-msg ${mine ? 'mine' : ''}`}>
              {!goal && m.about && (link ? <Link to={link}>About {m.about}</Link> : <small>About {m.about}</small>)}
              <p>{m.content}</p><small>{when(new Date(m.created_at))}</small>
            </div>
          )
        })}
      </div>
      <form onSubmit={send}><input aria-label={`Message ${name}`} maxLength={300} value={text} onChange={e => setText(e.target.value)} placeholder={goal ? 'Say something about this goal' : `Message ${name}`} /><button className="btn btn-career" disabled={busy || !text.trim()}>Send</button></form>
      {problem && <p role="alert" className="look-problem">{problem}</p>}
    </div>
  )
}
