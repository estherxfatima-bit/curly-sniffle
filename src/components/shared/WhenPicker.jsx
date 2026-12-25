import { useState } from 'react'
import { addDays } from 'date-fns'
import { iso, mondayOf } from '../../lib/partners'

// Saying yes to a task, and choosing when: a day's to-dos, or a week's list.
// onPick gets { to: 'today' | 'week', date }. later is for just saying yes.
export default function WhenPicker({ busy, onPick, onLater, onCancel }) {
  const [day, setDay] = useState(null)
  const now = new Date(), week = iso(mondayOf(now)), next = iso(addDays(mondayOf(now), 7))
  if (day != null) return (
    <form className="when-picker" onSubmit={e => { e.preventDefault(); if (day) onPick({ to: 'today', date: day }) }}>
      <input type="date" autoFocus aria-label="Which day" min={iso(now)} value={day} onChange={e => setDay(e.target.value)} />
      <button className="btn btn-career" disabled={busy || !day}>Add to that day</button><button type="button" className="btn btn-ghost" onClick={() => setDay(null)}>Back</button>
    </form>
  )
  return (
    <div className="when-picker" role="group" aria-label="When will you do it?">
      <p>When will you do it?</p>
      <button className="btn btn-career" disabled={busy} onClick={() => onPick({ to: 'today', date: iso(now) })}>Today</button>
      <button className="btn btn-ghost" disabled={busy} onClick={() => setDay('')}>Another day</button>
      <button className="btn btn-ghost" disabled={busy} onClick={() => onPick({ to: 'week', date: week })}>This week's list</button>
      <button className="btn btn-ghost" disabled={busy} onClick={() => onPick({ to: 'week', date: next })}>Next week's list</button>
      {onLater && <button className="btn btn-ghost" disabled={busy} onClick={onLater}>I'll decide later</button>}
      <button type="button" className="when-cancel" onClick={onCancel}>Cancel</button>
    </div>
  )
}
