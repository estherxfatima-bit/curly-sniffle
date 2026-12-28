import { useState } from 'react'
import { Link } from 'react-router-dom'
import { addTasks, areaOfGoal } from '../../lib/weekly'
import { iso, mondayOf } from '../../lib/partners'
import { MUST_DO_LIMIT, PRIORITY_LABELS, followsMoney, moneyLink } from '../../lib/constants'
import { amount, dated, inQuarter, milestonesOf, progressOf, spanOf } from '../../lib/goals'
import { useSave } from '../../hooks/useSave'
import { Form, Side } from '../money/bits'
import Ring from '../ui/Ring'
import { Figures, Step, Tag } from './bits'

const FIELDS = [{ key: 'title', label: 'Milestone', need: true }, { key: 'target_date', label: 'By', type: 'date' }]

function Milestone({ m, goal, all, userId, api, wanted }) {
  const steps = all.steps.filter(s => s.milestone_id === m.id), [open, setOpen] = useState(wanted === m.id || steps.some(s => s.id === wanted)), [editing, setEditing] = useState(false), [text, setText] = useState(''), [week, setWeek] = useState(false), { run, note, busy } = useSave()
  const must = all.milestones.filter(x => x.is_must_do && inQuarter(all.goals, { year: goal.year, q: goal.quarter }).some(g => g.id === x.goal_id)).length
  if (editing) return <Form fields={FIELDS} start={{ title: m.title, target_date: m.target_date || '' }} onSave={r => api.change('milestones', m.id, r)} onDelete={() => api.remove('milestones', m.id)} onClose={() => setEditing(false)} />
  return (
    <div className="gl-ms">
      <Step m={m} busy={busy} onTick={x => run(() => api.tick('milestones', x, goal.id))}>
        <button type="button" className="gl-ms-name" aria-expanded={open} onClick={() => setOpen(!open)}><span className={m.complete ? 'gone' : ''}>{m.title}</span><small>{[m.is_must_do && 'Must do', m.target_date && dated(m.target_date), steps.length > 0 && `${steps.filter(s => s.complete).length} of ${steps.length} steps`].filter(Boolean).join(', ')}</small></button>
      </Step>
      {open && <div className="gl-ms-in">
        {steps.map(s => <Step key={s.id} m={{ ...s, title: s.text }} busy={busy} onTick={() => run(() => api.tick('milestone_tasks', s, goal.id))}><p className={s.complete ? 'gone' : ''}>{s.text} <button className="wk-link" aria-label={`Delete the step: ${s.text}`} onClick={() => run(() => api.remove('milestone_tasks', s.id))}>Delete</button></p></Step>)}
        <form onSubmit={e => { e.preventDefault(); if (text.trim()) run(async () => { await api.add('milestone_tasks', { milestone_id: m.id, text: text.trim(), sort_order: steps.length }); setText('') }) }}><input aria-label={`Add a step to ${m.title}`} placeholder="Add a step" value={text} onChange={e => setText(e.target.value)} /></form>
        <p className="mo-links">{!m.complete && (week ? <span>Added to this week</span> : <button className="wk-link" disabled={busy} onClick={() => run(async () => { await addTasks(userId, iso(mondayOf(new Date())), [{ specific_task: m.title, area: areaOfGoal(goal), goal_id: goal.id, milestone_id: m.id, is_private: goal.is_private }]); setWeek(true) })}>Add to this week</button>)}
          <button className="wk-link" onClick={() => setEditing(true)}>Change</button>
          {(m.is_must_do || must < MUST_DO_LIMIT) && goal.quarter !== 'Year' && <button className="wk-link" disabled={busy} onClick={() => run(() => api.change('milestones', m.id, { is_must_do: !m.is_must_do }))}>{m.is_must_do ? 'Not a must do' : 'Make it a must do'}</button>}</p>
      </div>}{note}
    </div>
  )
}

export default function GoalOpen({ goal, all, cat, userId, api, wanted, onEdit, onOpen, onClose }) {
  const [adding, setAdding] = useState(false), [updating, setUpdating] = useState(false), [sure, setSure] = useState(false), { run, note, busy } = useSave()
  const p = progressOf(goal, all), own = milestonesOf(goal, all.milestones), year = all.goals.find(g => g.id === goal.parent_goal_id), subs = all.goals.filter(g => g.parent_goal_id === goal.id), actions = (goal.key_actions || '').split('\n').map(l => l.replace(/^[-•·▸*]\s*/, '').trim()).filter(Boolean)
  return (
    <Side title={goal.primary_goal} onClose={onClose}>
      <div className="gl-open">
        <p className="gl-about"><Tag cat={cat} /><span>{goal.quarter === 'Year' ? `All of ${goal.year}` : `${spanOf(goal.quarter)} ${goal.year}`}</span>{goal.priority_level && <span>{PRIORITY_LABELS[goal.priority_level]} priority</span>}</p>
        {year && <p className="wk-quiet">For your year: <button className="wk-link" onClick={() => onOpen(year.id)}>{year.primary_goal}</button></p>}
        {goal.description && <p className="gl-text">{goal.description}</p>}
        {goal.tracking_type !== 'theme' && (p.total > 0 || goal.tracking_type === 'metric') && <div className="gl-open-ring"><Ring pct={p.pct} cat={cat} size={112} />{goal.tracking_type !== 'metric' && <p><b>{p.done} of {p.total}</b>milestones met</p>}</div>}
        {goal.tracking_type === 'metric' && (updating ? <Form fields={[{ key: 'v', label: 'Where it is now', type: 'money', need: true, zero: true }]} start={{ v: String(goal.metric_current ?? '') }} onSave={r => api.change('goals', goal.id, { metric_current: r.v, updated_at: new Date().toISOString(), last_progress_at: new Date().toISOString() })} onClose={() => setUpdating(false)} />
          : <p>{amount(goal)}. {followsMoney(goal) ? <>It moves by itself. <Link className="wk-link" to={moneyLink(goal)}>Update it in Finance</Link></> : <button className="wk-link" onClick={() => setUpdating(true)}>Update it</button>}</p>)}
        {(goal.tracking_type !== 'metric' || (followsMoney(goal) && own.length > 0)) && goal.tracking_type !== 'theme' && <section><h3>Milestones</h3>
          {own.map(m => <Milestone key={m.id} m={m} goal={goal} all={all} userId={userId} api={api} wanted={wanted} />)}
          {adding ? <Form fields={FIELDS} say="Add milestone" onSave={r => api.add('milestones', { ...r, goal_id: goal.id, sort_order: own.length })} onClose={() => setAdding(false)} /> : <p className="mo-links"><button className="wk-link" onClick={() => setAdding(true)}>Add a milestone</button></p>}</section>}
        {subs.length > 0 && <section><h3>Working towards it</h3>{subs.map(g => <button type="button" className="mo-row" key={g.id} onClick={() => onOpen(g.id)}><p>{g.primary_goal}<small>{g.quarter === 'Year' ? 'All year' : spanOf(g.quarter)}</small></p><Figures goal={g} all={all} /></button>)}</section>}
        {goal.success_metrics && <section><h3>Done when</h3><p className="gl-text">{goal.success_metrics}</p></section>}
        {actions.length > 0 && <section><h3>Keep doing</h3><ul>{actions.map(a => <li key={a}>{a}</li>)}</ul></section>}
        {goal.minimum_action && <section><h3>On a hard week</h3><p className="gl-text">{goal.minimum_action}</p></section>}
        {note}
        <footer><button className="btn btn-career" onClick={() => onEdit(goal)}>Change this goal</button><button className="wk-link" disabled={busy} onClick={() => run(() => api.change('goals', goal.id, { is_private: !goal.is_private }))}>{goal.is_private ? 'Only you see this. Share it' : 'Keep it private'}</button>
          {sure ? <button className="wk-link mo-danger" disabled={busy} onClick={async () => { if (await run(() => api.remove('goals', goal.id))) onClose() }}>Yes, delete it and its milestones</button> : <button className="wk-link" onClick={() => setSure(true)}>Delete</button>}</footer>
      </div>
    </Side>
  )
}
