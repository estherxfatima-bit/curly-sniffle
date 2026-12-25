import { useEffect, useState } from 'react'
import { format } from 'date-fns'
import { Plus } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { DAYS, dayState, doneDays, target } from '../../lib/weekly'
import { buildTimeAllocation, parseTimeAllocationToMinutes } from '../../lib/constants'
import SubtaskList from '../shared/SubtaskList'
import Answer from './Answer'
import Fields from './Fields'
import { Mark } from './bits'

const LENGTHS = [15, 30, 45, 60, 90, 120, 180, 240, 360, 480]
const lengthName = m => (m < 60 ? `${m} minutes` : `${m / 60} hour${m === 60 ? '' : 's'}`)

// Everything inside one task: subtasks, days, how it went, and the details.
export default function TaskOpen({ task, now, cats, goals, userId, start, actions }) {
  const { update, tickDay, answered, next, toBusiness, dismiss, remove } = actions
  const [title, setTitle] = useState(task.specific_task)
  const [sub, setSub] = useState('')
  const [more, setMore] = useState(false)
  const [picking, setPicking] = useState(false)
  const [why, setWhy] = useState(null)
  const [sure, setSure] = useState(false)
  const subs = task.subtasks || [], goal = goals.find(g => g.id === task.goal_id)
  const setSubs = list => update(task, { subtasks: list })
  const rename = () => { const t = title.trim(); if (!t) setTitle(task.specific_task); else if (t !== task.specific_task) update(task, { specific_task: t }) }
  const addSub = e => { e.preventDefault(); if (sub.trim()) { setSubs([...subs, { id: crypto.randomUUID(), text: sub.trim(), complete: false }]); setSub('') } }
  const mins = parseTimeAllocationToMinutes(task.time_allocation) || 0

  return (
    <div className="wk-open" onClick={e => e.stopPropagation()}>
      {goal && <p className="wk-for">For: {goal.primary_goal}</p>}
      {task.carried_forward && task.prev_notes && <p className="wk-for">Last week: {task.prev_notes}</p>}
      <div className="wk-subs">
        {subs.length > 0 && <SubtaskList subtasks={subs} onToggle={id => setSubs(subs.map(s => (s.id === id ? { ...s, complete: !s.complete } : s)))} onEditText={(id, text) => setSubs(subs.map(s => (s.id === id ? { ...s, text } : s)))} onDelete={id => setSubs(subs.filter(s => s.id !== id))} onReorder={setSubs} />}
        <form onSubmit={addSub}><Plus size={16} aria-hidden="true" /><input aria-label={`Add a subtask to ${task.specific_task}`} placeholder="Add a subtask" maxLength={300} value={sub} onChange={e => setSub(e.target.value)} />{sub.trim() && <button className="wk-link">Add</button>}</form>
      </div>
      {target(task) > 1 && (
        <div className="wk-days" role="group" aria-label="Days you did it">
          {DAYS.map((d, i) => <button type="button" key={d} disabled={i > now} aria-label={`${d}${i > now ? ', not here yet' : ''}`} aria-pressed={doneDays(task).includes(i)} className={i === now ? 'now' : ''} onClick={() => tickDay(task, i)}><Mark state={dayState(task, i, now)} />{d.slice(0, 3)}</button>)}
        </div>
      )}
      <Answer key={`${task.id}${start || ''}${task.complete}${task.outcome || ''}`} task={task} start={start} onSave={a => answered(task, a)} />
      <button type="button" className="wk-link wk-more" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Hide details' : 'Change details'}</button>
      {more && (
        <div className="wk-details">
          <input aria-label="Task name" maxLength={300} value={title} onChange={e => setTitle(e.target.value)} onBlur={rename} onKeyDown={e => { if (e.key === 'Enter') e.target.blur() }} />
          <Fields value={{ ...task, picking }} cats={cats} goals={goals} onChange={({ picking: p, ...patch }) => { if (p !== undefined) setPicking(p); if (Object.keys(patch).length) update(task, patch) }} />
          <div className="wk-checks">
            <label><input type="checkbox" checked={!!task.recurring} onChange={e => update(task, { recurring: e.target.checked })} /> Add it every week</label>
            <label><input type="checkbox" checked={!!task.priority} onChange={e => update(task, { priority: e.target.checked })} /> Star it for the dashboard</label>
            <label><input type="checkbox" checked={!!task.is_private} disabled={!!task.business_item_id} onChange={e => update(task, { is_private: e.target.checked })} /> Hide it from my partner</label>
            <label>Takes about <select value={mins || ''} onChange={e => update(task, { time_allocation: e.target.value ? buildTimeAllocation(Math.floor(e.target.value / 60), e.target.value % 60) : null })}><option value="">not set</option>{[...new Set([...LENGTHS, ...(mins ? [mins] : [])])].sort((a, b) => a - b).map(m => <option key={m} value={m}>{lengthName(m)}</option>)}</select></label>
          </div>
          <Comments task={task} userId={userId} />
          {why != null ? (
            <form className="wk-why" onSubmit={e => { e.preventDefault(); dismiss(task, why.trim()) }}><input autoFocus aria-label="Why it's no longer needed" placeholder="Why isn't it needed any more?" maxLength={300} value={why} onChange={e => setWhy(e.target.value)} /><button className="btn btn-career" disabled={!why.trim()}>Take it off</button><button type="button" className="wk-link" onClick={() => setWhy(null)}>Cancel</button></form>
          ) : (
            <div className="wk-actions">
              {!task.complete && <button type="button" onClick={() => next(task)}>Move to next week</button>}
              {!task.complete && toBusiness && !task.business_item_id && !task.recurring && <button type="button" onClick={() => toBusiness(task)}>Send to Business</button>}
              {!task.complete && <button type="button" onClick={() => setWhy('')}>No longer needed</button>}
              {sure ? <button type="button" className="danger" onClick={() => remove(task)}>Yes, delete it</button> : <button type="button" onClick={() => setSure(true)}>Delete</button>}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function Comments({ task, userId }) {
  const [list, setList] = useState([])
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    let here = true
    supabase.from('comments').select('*').eq('task_id', task.id).order('created_at').then(({ data }) => { if (here) setList(data || []) })
    return () => { here = false }
  }, [task.id])
  async function add(e) {
    e.preventDefault()
    if (!text.trim()) return
    const { data, error: failed } = await supabase.from('comments').insert({ user_id: userId, task_id: task.id, content: text.trim() }).select().single()
    if (failed) return setError("That comment didn't save. Try again.")
    setList([...list, data]); setText(''); setError('')
  }
  return (
    <div className="wk-comments">
      {list.map(c => <p key={c.id}>{c.content}<small>{c.user_id === userId ? 'You' : 'Your partner'}, {format(new Date(c.created_at), 'd MMM, HH:mm')}</small></p>)}
      <form onSubmit={add}><input aria-label="Add a comment" placeholder="Add a comment" maxLength={1000} value={text} onChange={e => setText(e.target.value)} />{text.trim() && <button className="wk-link">Send</button>}</form>
      {error && <p className="wk-error" role="alert">{error}</p>}
    </div>
  )
}
