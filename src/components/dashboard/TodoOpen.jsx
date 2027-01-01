import { useState } from 'react'
import { Plus } from 'lucide-react'
import SubtaskList from '../shared/SubtaskList'
import { PRIORITY_LABELS, PRIORITY_LEVELS } from '../../lib/constants'
import { SIZES } from '../../lib/energy'
import { dayName, lengthOf, shiftDay } from '../../lib/todos'
import { BEFORE, inAnHour, readWhen, sayTime, timed } from '../../lib/when'

const LENGTHS = [5, 10, 15, 30, 45, 60, 90, 120, 180, 240, 360, 480]
export const Pick = ({ label, value, onChange, children, set }) => <label className={`wk-pick ${set ? 'on' : ''}`}><span className="wk-sr">{label}</span><select value={value} onChange={e => onChange(e.target.value)}>{children}</select></label>

// A few words that save when you leave the box.
function Words({ label, hint, value, onSave }) {
  const [text, setText] = useState(value || '')
  return <textarea aria-label={label} placeholder={hint} rows={Math.max(1, Math.min(8, text.split('\n').length))} maxLength={2000} value={text} onChange={e => setText(e.target.value)} onBlur={() => { if (text.trim() !== (value || '')) onSave(text.trim() || null) }} />
}

// Everything inside one to-do.
export default function TodoOpen({ todo, cats, goals, timing, today, actions }) {
  const { update, main, timer, move, toBusiness, remove } = actions
  const [name, setName] = useState(todo.text), [sub, setSub] = useState(''), [sure, setSure] = useState(false), [when, setWhen] = useState(false), [naming, setNaming] = useState(false)
  const subs = todo.subtasks || [], goal = goals.find(g => g.id === todo.goal_id), next = shiftDay(todo.date, 1)
  const inTitle = readWhen(todo.text, todo.date, { days: false }), later = todo.date === today ? inAnHour() : null
  const setSubs = subtasks => update(todo, { subtasks })
  const rename = () => { const t = name.trim(); if (!t) setName(todo.text); else if (t !== todo.text) { const w = !todo.scheduled_time && readWhen(t, todo.date, { days: false }); if (w) setName(w.text); update(todo, w ? { text: w.text, ...timed(w.time) } : { text: t }) } setNaming(false) }
  const addSub = e => { e.preventDefault(); if (sub.trim()) { setSubs([...subs, { id: crypto.randomUUID(), text: sub.trim(), complete: false }]); setSub('') } }
  // Finishing the last subtask finishes the to-do.
  const tickSub = id => { const list = subs.map(s => (s.id === id ? { ...s, complete: !s.complete } : s)), all = list.every(s => s.complete); update(todo, { subtasks: list, ...(all !== !!todo.complete ? { complete: all } : {}) }) }

  return (
    <div className="wk-open td-open">
      {goal && <p className="wk-for">For: {goal.primary_goal}</p>}
      {naming && <input className="td-name" autoFocus aria-label="To-do" maxLength={300} value={name} onChange={e => setName(e.target.value)} onBlur={rename} onKeyDown={e => { if (e.key === 'Enter') e.target.blur() }} />}
      <div className="wk-subs">
        {subs.length > 0 && <SubtaskList subtasks={subs} onToggle={tickSub} onEditText={(id, text) => setSubs(subs.map(s => (s.id === id ? { ...s, text } : s)))} onDelete={id => setSubs(subs.filter(s => s.id !== id))} onReorder={setSubs} />}
        <form onSubmit={addSub}><Plus size={16} aria-hidden="true" /><input aria-label={`Add a subtask to ${todo.text}`} placeholder="Add a subtask" maxLength={300} value={sub} onChange={e => setSub(e.target.value)} />{sub.trim() && <button className="wk-link">Add</button>}</form>
      </div>
      <Words key={`n${todo.notes}`} label="Notes" hint="Notes" value={todo.notes} onSave={notes => update(todo, { notes })} />
      {todo.complete && <Words key={`d${todo.completion_note}`} label="How it went" hint="How did it go?" value={todo.completion_note} onSave={completion_note => update(todo, { completion_note })} />}

      <div className="wk-fields">
        <Pick label="Category" set value={todo.category || 'Personal'} onChange={category => update(todo, { category })}>{cats.map(c => <option key={c.id}>{c.name}</option>)}</Pick>
        <Pick label="Priority" set={!!todo.priority_level} value={todo.priority_level || ''} onChange={p => update(todo, { priority_level: p || null })}><option value="">Priority</option>{PRIORITY_LEVELS.map(p => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}</Pick>
        {(goals.length > 0) && <Pick label="Goal" set={!!goal} value={goal ? todo.goal_id : ''} onChange={g => update(todo, { goal_id: g || null })}><option value="">Goal</option>{goals.map(g => <option key={g.id} value={g.id}>{g.primary_goal}</option>)}</Pick>}
        <Pick label="How long it takes" set={!!todo.duration_minutes} value={todo.duration_minutes || ''} onChange={m => update(todo, { duration_minutes: m ? Number(m) : null })}><option value="">How long</option>{[...new Set([...LENGTHS, ...(todo.duration_minutes ? [todo.duration_minutes] : [])])].sort((a, b) => a - b).map(m => <option key={m} value={m}>{lengthOf(m)}</option>)}</Pick>
        <Pick label="Energy it takes" set={!!todo.effort} value={todo.effort || ''} onChange={v => update(todo, { effort: v || null })}><option value="">Energy it takes</option>{SIZES.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</Pick>
        <label className={`td-time ${todo.scheduled_time ? 'on' : ''}`}>At <input type="time" aria-label="Time of day" value={todo.scheduled_time || ''} onChange={e => update(todo, { scheduled_time: e.target.value || null, ...(e.target.value ? {} : { remind_before: null }) })} /></label>
        {todo.scheduled_time && !todo.complete && <Pick label="Remind me" set={todo.remind_before != null} value={todo.remind_before ?? ''} onChange={v => update(todo, v === '' ? { remind_before: null } : timed(todo.scheduled_time, Number(v)))}><option value="">Remind me</option>{BEFORE.map(([n, say]) => <option key={n} value={n}>Remind me {say}</option>)}</Pick>}
        {!todo.scheduled_time && !todo.complete && inTitle && <button type="button" className="wk-link" onClick={() => { setName(inTitle.text); update(todo, { text: inTitle.text, ...timed(inTitle.time) }) }}>Set it for {sayTime(inTitle.time)} and remind me</button>}
      </div>
      <div className="wk-checks"><label><input type="checkbox" checked={!!todo.is_private} onChange={e => update(todo, { is_private: e.target.checked })} /> Hide it from my partner</label>{todo.time_spent_minutes > 0 && <span>{lengthOf(todo.time_spent_minutes)} spent so far</span>}</div>

      <div className="wk-actions">
        {!todo.complete && <button type="button" onClick={() => main(todo.pinned ? null : todo)}>{todo.pinned ? 'Not the most important' : 'Make it the most important'}</button>}
        {(!todo.complete || timing) && <button type="button" onClick={() => timer(todo)}>{timing ? 'Stop the timer' : 'Start a timer'}</button>}
        {!todo.complete && !todo.archived && <button type="button" onClick={() => move(todo, next)}>Move to {dayName(next, today)}</button>}
        {!todo.complete && !todo.archived && (when ? <input type="date" autoFocus aria-label="Move to this day" onChange={e => { if (e.target.value.length === 10 && e.target.value > '2020' && e.target.value !== todo.date) move(todo, e.target.value) }} /> : <button type="button" onClick={() => setWhen(true)}>Another day</button>)}
        {!todo.complete && !todo.archived && todo.remind_before != null && later && <button type="button" onClick={() => update(todo, timed(later, 0))}>Remind me in an hour</button>}
        <button type="button" onClick={() => setNaming(true)}>Rename</button>
        {toBusiness && !todo.business_item_id && !todo.complete && !todo.archived && <button type="button" onClick={() => toBusiness(todo)}>Send to Business</button>}
        {sure ? <button type="button" className="danger" onClick={() => remove(todo)}>Yes, delete it</button> : <button type="button" onClick={() => setSure(true)}>Delete</button>}
      </div>
    </div>
  )
}
