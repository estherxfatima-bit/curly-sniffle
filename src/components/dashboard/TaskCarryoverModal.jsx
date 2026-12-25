import { useState } from 'react'
import { createPortal } from 'react-dom'
import useLockBodyScroll from '../../hooks/useLockBodyScroll'
import { useSave } from '../../hooks/useSave'
import { dayName } from '../../lib/todos'

const CHOICES = [['today', 'Today'], ['later', 'Later'], ['drop', 'Let it go']]

// What's left from earlier days. Everything comes to today unless you say otherwise.
export default function TaskCarryoverModal({ tasks, today, onSettle, onClose }) {
  useLockBodyScroll()
  const [picked, setPicked] = useState({}), { run, note, busy } = useSave(), of = t => picked[t.id] || 'today'
  const days = [...new Set(tasks.map(t => t.date))], all = c => setPicked(Object.fromEntries(tasks.map(t => [t.id, c])))
  return createPortal(
    <div className="modal-overlay" onClick={onClose}><div className="modal wk td-left" role="dialog" aria-label="Left from earlier" onClick={e => e.stopPropagation()}>
      <h2>Left from {days.length === 1 ? dayName(days[0], today) : 'earlier'}</h2>
      <p>What happens to {tasks.length === 1 ? 'it' : 'each one'}? Later keeps it in Saved for later.</p>
      {tasks.length > 2 && <p className="td-all">Set them all: {CHOICES.map(([id, name]) => <button type="button" className="wk-link" key={id} onClick={() => all(id)}>{name}</button>)}</p>}
      <div>{tasks.map(t => (
        <section key={t.id}><p><b>{t.text}</b>{days.length > 1 && <small>From {dayName(t.date, today)}</small>}</p>
          <div role="group" aria-label={`What happens to ${t.text}`}>{CHOICES.map(([id, name]) => <button type="button" key={id} aria-pressed={of(t) === id} onClick={() => setPicked({ ...picked, [t.id]: id })}>{name}</button>)}</div></section>
      ))}</div>
      {note}
      <footer><button type="button" className="btn btn-career" disabled={busy} onClick={() => run(() => onSettle(Object.fromEntries(CHOICES.map(([id]) => [id, tasks.filter(t => of(t) === id)]))))}>{busy ? 'Saving…' : 'Save'}</button><button type="button" className="wk-link" onClick={onClose}>Ask me later</button></footer>
    </div></div>, document.body)
}
