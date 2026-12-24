import { useState } from 'react'
import { Link } from 'react-router-dom'
import { addDays, format, parseISO, startOfWeek } from 'date-fns'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { Copy, Check } from 'lucide-react'
import { EFFORT, areaStyle, byUrgency, daysSince, dueState, effortOf, involves, isDecision, isFlat, isQuiet, lastWeeks, openBlockers, outcomeWeeks, scheduleText, weekOf } from '../../lib/business'
import { supabase } from '../../lib/supabase'

const SHOWN = 5
const iso = d => format(d, 'yyyy-MM-dd')
const short = d => format(parseISO(d), 'd MMM')
const COLORS = ['var(--business)', 'var(--creative)', 'var(--career)', 'var(--finance)', 'var(--personal)']

// The weekly sit-down: what moved, what hasn't, and who's carrying what.
export default function ReviewView({ space, userId, data, onPatch, onEdit, onChanged, onError }) {
  const { items, blockers, areas, projects, checklists, entries, logs, outcomes, outcomeWeeks: typed, sources } = data
  const { members } = space
  const [all, setAll] = useState(false)
  const tasks = items.filter(i => i.kind === 'task'), open = tasks.filter(t => !t.done)
  const today = iso(new Date()), monday = weekOf(new Date()), sunday = iso(addDays(startOfWeek(new Date(), { weekStartsOn: 1 }), 6)), nextWeek = iso(addDays(new Date(), 7))
  const nameOf = id => members.find(m => m.user_id === id)?.display_name || 'No owner'
  const areaOf = t => areas.find(a => a.id === t.area_id)
  const overdue = t => dueState(t) === 'overdue'
  const worth = open.filter(t => overdue(t) || isQuiet(t, space.stale_days)).sort(byUrgency)
  const blocked = open.filter(t => t.stage === 'waiting' || openBlockers(t, blockers, items).length)
  const doneThisWeek = tasks.filter(t => t.done && t.done_at && weekOf(t.done_at) === monday)
  const coming = open.filter(t => t.due_date >= today && t.due_date <= nextWeek).sort((a, b) => (a.due_date < b.due_date ? -1 : 1))
  const routines = id => entries.filter(e => { const l = checklists.find(c => c.id === e.checklist_id); return l && !l.user_id && !l.paused && l.repeat_on === 'weekly' && e.owner_id === id }).length
  const stuck = logs.filter(l => l.status === 'blocked' && !logs.some(x => x.entry_id === l.entry_id && x.for_date > l.for_date)).map(l => ({ ...l, entry: entries.find(e => e.id === l.entry_id) })).filter(l => l.entry)

  // Projects and areas where nothing at all has happened for a while.
  const latest = dates => dates.filter(Boolean).sort().at(-1)
  const still = [
    ...projects.filter(p => p.status === 'active').map(p => ({ key: p.id, name: p.name, to: `/business/${p.area_id}/projects?id=${p.id}`, at: latest([p.last_update_at, ...tasks.filter(t => t.project_id === p.id).map(t => t.last_update_at)]) })),
    ...areas.map(a => ({ key: a.id, name: a.name, to: `/business/${a.id}`, at: latest([a.updated_at, ...tasks.filter(t => t.area_id === a.id).map(t => t.last_update_at)]) })),
  ].filter(x => daysSince(x.at) >= space.stale_area_days)
  const milestones = open.filter(t => t.is_milestone && overdue(t))
  const results = outcomes.map(o => ({ o, area: areas.find(a => a.id === o.area_id), rows: outcomeWeeks(o, typed, sources) }))
  const flat = results.filter(r => isFlat(r.rows))

  const people = members.map(m => {
    const theirs = open.filter(t => t.owner_id === m.user_id)
    return { id: m.user_id, name: m.display_name, open: theirs, helping: open.filter(t => t.owner_id !== m.user_id && involves(t, m.user_id)).length, due: theirs.filter(t => t.due_date >= today && t.due_date <= sunday), late: theirs.filter(overdue),
      done: doneThisWeek.filter(t => (t.owner_id || t.done_by) === m.user_id), effort: effortOf(theirs), routines: routines(m.user_id) }
  })
  const unowned = open.filter(t => !t.owner_id)

  const list = rows => (rows.length ? rows.map(t => `- ${t.title} (${nameOf(t.owner_id)}${t.due_date ? `, ${short(t.due_date)}` : ''})`).join('\n') : '- Nothing')
  const summary = [
    `${space.name}: week of ${short(monday)}`, '', 'Coming up in the next 7 days', list(coming), '', 'Overdue', list(open.filter(overdue)), '', 'Waiting or blocked', list(blocked), '',
    'Finished this week', list(doneThisWeek), ...(results.length ? ['', 'Results', ...results.map(r => `- ${r.o.name}: ${r.rows.length ? `${r.rows.at(-1).value} (week of ${short(r.rows.at(-1).week)})` : 'nothing recorded'}`)] : []),
  ].join('\n')

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 20 }}>
      <section className="card" aria-label="This week">
        <div className="flex items-start gap-3 wrap">
          <div style={{ flex: 1, minWidth: 220 }}><h3>Week of {short(monday)}</h3>
            <p style={{ fontSize: 14, marginTop: 4, color: 'var(--text)' }}>{doneThisWeek.length} finished, {coming.length} due in the next 7 days, {open.filter(overdue).length} overdue, {blocked.length} waiting.</p></div>
          <CopyButton text={summary} />
        </div>
      </section>

      <section className="card" aria-label="Worth talking about">
        <h3>Worth talking about</h3>
        <p style={{ fontSize: 13, margin: '2px 0 8px' }}>Overdue, or nothing new for {space.stale_days} days. Change the date, say what's in the way, or hand it over.</p>
        {worth.length === 0 && <p style={{ fontSize: 13, fontStyle: 'italic' }}>Nothing has gone quiet.</p>}
        {(all ? worth : worth.slice(0, SHOWN)).map(t => <CheckIn key={t.id} task={t} area={areaOf(t)} space={space} userId={userId} waiting={openBlockers(t, blockers, items)} owner={nameOf(t.owner_id)} members={members} onPatch={onPatch} onEdit={onEdit} onChanged={onChanged} onError={onError} />)}
        {worth.length > SHOWN && <button className="btn btn-sm btn-ghost" style={{ marginTop: 10 }} onClick={() => setAll(v => !v)}>{all ? 'Show fewer' : `Show all ${worth.length}`}</button>}
        {stuck.map(l => <p key={l.entry_id} style={{ fontSize: 13, paddingTop: 8 }}>Routine blocked: <strong style={{ color: 'var(--text)' }}>{l.entry.title}</strong>, {short(l.for_date)}. {l.note}</p>)}
      </section>

      {(still.length > 0 || milestones.length > 0 || flat.length > 0) && (
        <section className="card" aria-label="Not moving">
          <h3>Not moving</h3>
          <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 14, display: 'grid', gap: 6, color: 'var(--text)' }}>
            {milestones.map(t => <li key={t.id}><button className="business-link" onClick={() => onEdit(t)}>{t.title}</button>: milestone was due {short(t.due_date)}.</li>)}
            {still.map(x => <li key={x.key}><Link to={x.to} className="business-link">{x.name}</Link>: nothing new for {daysSince(x.at)} days.</li>)}
            {flat.map(r => <li key={r.o.id}><Link to={`/business/${r.area.id}/numbers`} className="business-link">{r.o.name}</Link>: the same for three weeks. Is it priorities, something blocked, or too little time?</li>)}
          </ul>
        </section>
      )}

      <section className="card" aria-label="Who has what">
        <h3>Who has what</h3>
        <p style={{ fontSize: 13, margin: '2px 0 12px' }}>A starting point for sharing work out. It doesn't show hours, or work that isn't written down.</p>
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table business-people">
            <thead><tr><th /><th>Due this week</th><th>Overdue</th><th>All open</th><th>Finished this week</th><th>Weekly routines</th><th>Effort</th></tr></thead>
            <tbody>
              {people.map(p => <tr key={p.id}><th scope="row">{p.name}</th><td>{p.due.length}</td><td>{p.late.length}</td><td>{p.open.length}{p.helping > 0 && <small> + helping on {p.helping}</small>}</td><td>{p.done.length}</td><td>{p.routines}</td><td><Sizes tasks={p.open} /></td></tr>)}
              <tr><th scope="row">No owner</th><td>{unowned.filter(t => t.due_date >= today && t.due_date <= sunday).length}</td><td>{unowned.filter(overdue).length}</td><td>{unowned.length}</td><td /><td /><td><Sizes tasks={unowned} /></td></tr>
            </tbody>
          </table>
        </div>
        <Trend tasks={tasks} members={members} />
        <SizeUp tasks={open} onPatch={onPatch} />
      </section>
      {checklists.some(l => !l.user_id) && <p style={{ fontSize: 12 }}>Shared routines: {checklists.filter(l => !l.user_id).map(l => `${l.name} (${scheduleText(l).toLowerCase()})`).join(', ')}.</p>}
    </div>
  )
}

function Sizes({ tasks }) {
  const n = k => tasks.filter(t => t.effort === k).length, { unsized } = effortOf(tasks)
  const parts = Object.keys(EFFORT).filter(k => n(k)).map(k => `${n(k)} ${k}`)
  return <span style={{ whiteSpace: 'nowrap' }}>{parts.join(', ')}{unsized > 0 && <small>{parts.length > 0 && ', '}{unsized} not sized</small>}</span>
}

// One task that's gone quiet, with the four useful things to do about it.
function CheckIn({ task, area, space, userId, waiting, owner, members, onPatch, onEdit, onChanged, onError }) {
  const [mode, setMode] = useState(null)
  const [value, setValue] = useState('')
  const start = (m, v = '') => { setMode(mode === m ? null : m); setValue(v) }
  async function note(blocked) {
    const { error } = await supabase.from('business_comments').insert({ space_id: space.id, item_id: task.id, user_id: userId, body: value.trim() })
    if (error) { onError(`Couldn't save that: ${error.message}`); return }
    if (blocked) await onPatch([task.id], { stage: 'waiting' })
    setMode(null); await onChanged()
  }
  const quiet = daysSince(task.last_update_at)
  return (
    <div style={{ padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
      <button className="business-link" style={{ fontSize: 14 }} onClick={() => onEdit(task)}>{task.title}</button>
      <p style={{ fontSize: 12, color: 'var(--text-3)', margin: '3px 0 8px' }}><span style={{ color: areaStyle(area).color, fontWeight: 600 }}>{area?.name}</span> · {owner} · {task.due_date ? `due ${short(task.due_date)}` : 'no date'} · {Math.abs(new Date(task.last_update_at) - new Date(task.created_at)) < 5000 ? 'added' : 'last update'} {quiet === 0 ? 'today' : quiet === 1 ? 'yesterday' : `${quiet} days ago`}{waiting.length > 0 && ` · waiting on ${waiting.map(w => w.title).join(', ')}`}{isDecision(task) && ' · decision'}</p>
      <div className="flex gap-1 wrap">
        {[['date', 'New date'], ['blocked', 'Blocked'], ['owner', 'Hand over'], ['note', 'What changed']].map(([m, l]) => <button key={m} className={`btn btn-xs ${mode === m ? 'btn-business' : 'btn-ghost'}`} aria-expanded={mode === m} onClick={() => start(m, m === 'date' ? task.due_date || '' : m === 'owner' ? task.owner_id || '' : '')}>{l}</button>)}
      </div>
      {mode && (
        <form className="flex gap-2" style={{ marginTop: 8 }} onSubmit={async e => {
          e.preventDefault()
          if (mode === 'date') { if (value && await onPatch([task.id], { due_date: value, ...(task.start_date > value ? { start_date: value } : {}) })) setMode(null) }
          else if (mode === 'owner') { if (await onPatch([task.id], { owner_id: value || null })) setMode(null) }
          else if (value.trim()) note(mode === 'blocked')
        }}>
          {mode === 'date' ? <input type="date" value={value} onChange={e => setValue(e.target.value)} aria-label="New date" />
            : mode === 'owner' ? <select value={value} onChange={e => setValue(e.target.value)} aria-label="Hand over to"><option value="">No owner</option>{members.map(m => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}</select>
            : <input autoFocus value={value} onChange={e => setValue(e.target.value)} placeholder={mode === 'blocked' ? "What's in the way?" : 'A line on where this is'} aria-label={mode === 'blocked' ? "What's in the way?" : 'What changed'} />}
          <button className="btn btn-sm btn-business" type="submit">Save</button>
        </form>
      )}
    </div>
  )
}

// Eight weeks of finished work per person, so one busy week doesn't tell the story.
function Trend({ tasks, members }) {
  const [by, setBy] = useState('count')
  const weeks = lastWeeks(8), done = tasks.filter(t => t.done && t.done_at)
  const rows = weeks.map(w => ({ label: short(w), ...Object.fromEntries(members.map(m => { const list = done.filter(t => weekOf(t.done_at) === w && (t.owner_id || t.done_by) === m.user_id); return [m.user_id, by === 'count' ? list.length : effortOf(list).points] })) }))
  if (!done.length) return <p style={{ fontSize: 13, fontStyle: 'italic', marginTop: 16 }}>Finished work per person builds up here as you tick tasks off.</p>
  return (
    <div style={{ marginTop: 20 }}>
      <div className="flex items-center gap-2 wrap mb-2"><h4 style={{ marginRight: 'auto' }}>Finished each week</h4>
        {members.map((m, i) => <span key={m.user_id} className="flex items-center gap-1" style={{ fontSize: 12 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: COLORS[i % COLORS.length] }} />{m.display_name}</span>)}
        <select value={by} onChange={e => setBy(e.target.value)} aria-label="Measure" style={{ width: 'auto', fontSize: 12, padding: '4px 6px' }}><option value="count">Number of tasks</option><option value="effort">Effort (small 1, medium 3, large 6)</option></select></div>
      <ResponsiveContainer width="100%" height={170}>
        <BarChart data={rows} barGap={2} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" /><XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--text-3)' }} axisLine={false} tickLine={false} /><YAxis allowDecimals={false} width={26} tick={{ fontSize: 11, fill: 'var(--text-3)' }} axisLine={false} tickLine={false} />
          <Tooltip cursor={{ fill: 'var(--bg-2)' }} labelFormatter={l => `Week of ${l}`} contentStyle={{ background: 'var(--card-bg)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }} itemStyle={{ color: 'var(--text)' }} labelStyle={{ color: 'var(--text-2)' }} />
          {members.map((m, i) => <Bar key={m.user_id} dataKey={m.user_id} name={m.display_name} fill={COLORS[i % COLORS.length]} radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />)}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

function SizeUp({ tasks, onPatch }) {
  const rows = tasks.filter(t => !t.effort).sort(byUrgency)
  if (!rows.length) return null
  return (
    <details className="business-details" style={{ marginTop: 14 }}>
      <summary>Size up tasks ({rows.length} left)</summary>
      <p style={{ fontSize: 13, margin: '6px 0' }}>{Object.values(EFFORT).map(e => `${e.label} is ${e.hint}`).join('. ')}. Rough is fine, and either of you can change it.</p>
      {rows.slice(0, 10).map(t => <div key={t.id} className="flex items-center gap-1" style={{ padding: '5px 0' }}><span style={{ flex: 1, fontSize: 13, color: 'var(--text)' }}>{t.title}</span>{Object.entries(EFFORT).map(([k, e]) => <button key={k} className="btn btn-xs btn-ghost" aria-label={`${t.title}: ${e.label}`} onClick={() => onPatch([t.id], { effort: k })}>{e.label}</button>)}</div>)}
    </details>
  )
}

function CopyButton({ text }) {
  const [done, setDone] = useState(null)
  return (
    <span>
      <button className="btn btn-sm btn-ghost" onClick={async () => { try { await navigator.clipboard.writeText(text); setDone('ok') } catch { setDone('fail') } }}>{done === 'ok' ? <Check size={13} /> : <Copy size={13} />} {done === 'ok' ? 'Copied' : 'Copy summary'}</button>
      {done === 'fail' && <textarea readOnly value={text} aria-label="Weekly summary" style={{ display: 'block', marginTop: 8, minHeight: 140, fontSize: 12 }} />}
    </span>
  )
}
