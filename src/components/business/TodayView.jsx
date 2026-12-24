import { useState } from 'react'
import { format, addDays, parseISO } from 'date-fns'
import { Check, Link2, Pencil, Plus, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { areaStyle, byUrgency, entryToday, involves, scheduleText } from '../../lib/business'
import DueLabel from './DueLabel'
import ChecklistModal from './ChecklistModal'

const PRIORITIES = 3
const iso = d => format(d, 'yyyy-MM-dd')

// One quick screen for the day: up to three priorities, then the routines due.
export default function TodayView({ space, userId, data, todayIds, onToggle, onEdit, onPull, onUnpull, onChanged, onError }) {
  const { checklists, entries, logs, items, areas } = data
  const { members } = space
  const [editing, setEditing] = useState(null)
  const [choosing, setChoosing] = useState(false)
  const [missing, setMissing] = useState(null) // the missed line being dealt with
  const today = iso(new Date())
  const tasks = items.filter(i => i.kind === 'task')
  const chosen = todayIds.map(id => tasks.find(t => t.id === id)).filter(Boolean)
  const options = tasks.filter(t => !t.done && !todayIds.includes(t.id) && (!t.owner_id || involves(t, userId))).sort(byUrgency)

  const rows = checklists.flatMap(list => entries.filter(e => e.checklist_id === list.id).map(e => entryToday(e, list, logs, tasks)).filter(Boolean))
  const mine = r => !r.entry.owner_id || r.entry.owner_id === userId
  const due = rows.filter(r => r.isDue), missed = rows.filter(r => r.missed && mine(r))
  const lists = checklists.filter(l => due.some(r => r.list.id === l.id))
  const doneCount = due.filter(r => r.log?.status === 'done').length

  async function record(entry, date, status, extra = {}) {
    const { error } = await supabase.from('business_checklist_log').upsert(
      { space_id: space.id, entry_id: entry.id, for_date: date, status, user_id: userId, moved_to: null, note: null, ...extra }, { onConflict: 'entry_id,for_date' })
    if (error) { onError(`That didn't save: ${error.message}`, () => record(entry, date, status, extra)); return }
    if (status === 'blocked' && entry.item_id) await supabase.from('business_items').update({ stage: 'waiting' }).eq('id', entry.item_id).eq('done', false)
    setMissing(null)
    await onChanged()
  }
  async function clear(entry) {
    const { error } = await supabase.from('business_checklist_log').delete().eq('entry_id', entry.id).eq('for_date', today)
    if (error) onError(`That didn't save: ${error.message}`, () => clear(entry)); else await onChanged()
  }

  return (
    <div className="business-today">
      <section className="card" aria-label="My priorities today">
        <h3>My priorities</h3>
        <p style={{ fontSize: 13, margin: '2px 0 10px' }}>Up to {PRIORITIES}. They show in your Life OS day too.</p>
        {chosen.map(t => (
          <div key={t.id} className="business-tick">
            <Tick done={t.done} label={t.title} onClick={() => onToggle(t)} />
            <button className="business-tick-text" onClick={() => onEdit(t)}><span style={{ textDecoration: t.done ? 'line-through' : 'none' }}>{t.title}</span><small>{areas.find(a => a.id === t.area_id)?.name} {!t.done && <DueLabel item={t} />}</small></button>
            {!t.done && <button className="btn-icon" aria-label={`Take ${t.title} off today`} onClick={() => onUnpull(t)}><X size={13} /></button>}
          </div>
        ))}
        {chosen.length === 0 && !choosing && <p style={{ fontSize: 13, fontStyle: 'italic', padding: '4px 0 10px' }}>Nothing picked yet. What would make today count?</p>}
        {chosen.length < PRIORITIES && !choosing && <button className="btn btn-sm btn-ghost" onClick={() => setChoosing(true)}><Plus size={13} /> Pick a priority</button>}
        {choosing && (
          <div style={{ marginTop: 8 }}>
            <div className="flex items-center justify-between"><h4>Yours and shared, most urgent first</h4><button className="btn-icon" aria-label="Close" onClick={() => setChoosing(false)}><X size={13} /></button></div>
            {options.length === 0 && <p style={{ fontSize: 13 }}>No open tasks left to pick.</p>}
            {options.slice(0, 8).map(t => (
              <button key={t.id} className="business-pick" style={{ borderLeftColor: areaStyle(areas.find(a => a.id === t.area_id)).color }} onClick={async () => { await onPull(t, 'today'); if (chosen.length + 1 >= PRIORITIES) setChoosing(false) }}>{t.title} <small><DueLabel item={t} /></small></button>
            ))}
          </div>
        )}
      </section>

      <section className="card" aria-label="Checklists">
        <div className="flex items-center gap-2 mb-3">
          <h3 style={{ flex: 1 }}>Checklists {due.length > 0 && <span style={{ fontSize: 13, fontWeight: 400, color: 'var(--text-3)' }}>{doneCount} of {due.length}</span>}</h3>
          <button className="btn btn-sm btn-ghost" onClick={() => setEditing({})}><Plus size={13} /> New</button>
        </div>
        {checklists.length === 0 && <p style={{ fontSize: 13, fontStyle: 'italic' }}>Make one for anything you do again and again, such as checking replies each morning.</p>}
        {checklists.length > 0 && lists.length === 0 && <p style={{ fontSize: 13, fontStyle: 'italic' }}>Nothing due today.</p>}
        {lists.map(list => (
          <div key={list.id} style={{ marginBottom: 14 }}>
            <h4 className="flex items-center gap-1">{list.name}{list.user_id && <span style={{ fontWeight: 400, fontSize: 12 }}>· just you</span>}<button className="btn-icon" aria-label={`Edit ${list.name}`} onClick={() => setEditing(list)}><Pencil size={11} /></button></h4>
            {due.filter(r => r.list.id === list.id).map(({ entry, log, task }) => {
              const who = members.find(m => m.user_id === entry.owner_id)?.display_name
              const by = log?.status === 'done' && members.find(m => m.user_id === log.user_id)?.display_name
              const other = { skipped: 'skipped', blocked: `blocked${log?.note ? `: ${log.note}` : ''}`, moved: log?.moved_to && `moved to ${format(parseISO(log.moved_to), 'd MMM')}` }[log?.status]
              return (
                <div key={entry.id} className="business-tick">
                  <Tick done={log?.status === 'done'} label={entry.title} onClick={() => (log?.status === 'done' ? clear(entry) : record(entry, today, 'done'))} />
                  <span className="business-tick-text" onClick={() => (log?.status === 'done' ? clear(entry) : record(entry, today, 'done'))}>
                    <span style={{ textDecoration: log?.status === 'done' ? 'line-through' : 'none' }}>{entry.title}</span>
                    {(who || by || other) && <small>{[who && !by ? who : null, by && !list.user_id && `done by ${by}`, other].filter(Boolean).join(' · ')}</small>}
                  </span>
                  {task && <button className="btn-icon" aria-label={`Open the task for ${entry.title}`} onClick={() => onEdit(task)}><Link2 size={13} /></button>}
                  {log?.status !== 'done' && <button className="btn btn-xs btn-ghost" onClick={() => (log ? clear(entry) : setMissing({ entry, date: today }))}>{log ? 'Undo' : 'Not today'}</button>}
                </div>
              )
            })}
          </div>
        ))}
        {missed.length > 0 && (
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12, marginTop: 4 }}>
            <h4>Missed last time</h4>
            {missed.map(r => (
              <div key={r.entry.id} className="business-tick">
                <span className="business-tick-text">{r.entry.title}<small>{r.list.name} · {format(parseISO(r.missed), 'EEE d MMM')}</small></span>
                <button className="btn btn-xs btn-ghost" onClick={() => setMissing({ entry: r.entry, date: r.missed })}>Decide</button>
              </div>
            ))}
          </div>
        )}
        {missing && <Decide key={`${missing.entry.id}${missing.date}`} {...missing} today={today} onClose={() => setMissing(null)} onPick={(status, extra) => record(missing.entry, missing.date, status, extra)} />}
        {checklists.length > 0 && (
          <details className="business-details" style={{ marginTop: 12 }}>
            <summary>All checklists and past record</summary>
            {checklists.map(l => {
              const ids = entries.filter(e => e.checklist_id === l.id).map(e => e.id)
              const past = logs.filter(x => ids.includes(x.entry_id)), last = past.filter(x => x.status === 'done').map(x => x.for_date).sort().at(-1)
              return <button key={l.id} className="business-pick" style={{ borderLeftColor: 'var(--business)' }} onClick={() => setEditing(l)}>{l.name} <small>· {l.paused ? 'Paused' : scheduleText(l)} · {past.filter(x => x.status === 'done').length} ticks in 60 days{last ? `, last ${format(parseISO(last), 'd MMM')}` : ''}</small></button>
            })}
          </details>
        )}
      </section>
      {editing && <ChecklistModal list={editing} entries={editing.id ? entries.filter(e => e.checklist_id === editing.id) : []} space={space} userId={userId} members={members} tasks={tasks}
        onClose={() => setEditing(null)} onSaved={() => { setEditing(null); onChanged() }} />}
    </div>
  )
}

function Tick({ done, label, onClick }) {
  return <button className="business-tick-button" onClick={onClick} aria-pressed={done} aria-label={`${done ? 'Untick' : 'Tick'} ${label}`}><span className={`toggle-dot ${done ? 'done' : ''}`}>{done && <Check size={11} color="#fff" strokeWidth={3} />}</span></button>
}

function Decide({ entry, date, today, onPick, onClose }) {
  const [when, setWhen] = useState(iso(addDays(new Date(), 1)))
  const [note, setNote] = useState('')
  return (
    <div role="group" aria-label={`What about ${entry.title}`} style={{ background: 'var(--business-tint)', borderRadius: 'var(--radius)', padding: 12, marginTop: 10 }}>
      <div className="flex items-center justify-between"><strong style={{ fontSize: 13, color: 'var(--text)' }}>{entry.title}</strong><button className="btn-icon" aria-label="Close" onClick={onClose}><X size={13} /></button></div>
      <div className="flex gap-2 wrap" style={{ marginTop: 8 }}>
        {date < today && <button className="btn btn-sm btn-business" onClick={() => onPick('moved', { moved_to: today })}>Do it today</button>}
        <button className="btn btn-sm btn-ghost" onClick={() => onPick('skipped')}>Skip this one</button>
      </div>
      <div className="flex gap-2" style={{ marginTop: 8 }}><input type="date" value={when} min={iso(addDays(new Date(), 1))} onChange={e => setWhen(e.target.value)} aria-label="Move to" /><button className="btn btn-sm btn-ghost" disabled={!when || when <= today} onClick={() => onPick('moved', { moved_to: when })}>Move</button></div>
      <div className="flex gap-2" style={{ marginTop: 8 }}><input value={note} onChange={e => setNote(e.target.value)} placeholder="What's in the way?" aria-label="What's in the way?" /><button className="btn btn-sm btn-ghost" disabled={!note.trim()} onClick={() => onPick('blocked', { note: note.trim() })}>Blocked</button></div>
    </div>
  )
}
