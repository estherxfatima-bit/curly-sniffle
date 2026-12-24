import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { Plus, ChevronLeft, ListPlus, Bookmark, X, Pencil } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import TaskFinder from './TaskFinder'
import MeetingModal from './MeetingModal'
import TaskRow from './TaskRow'
import { hasPhase83, paths } from '../../lib/business'

const day = d => format(parseISO(d), 'EEE d MMM yyyy')

// Ideas to sort, and what was said in meetings. Both turn into tasks.
export default function NotesView({ space, area, userId, data, openId, onAdd, onEdit, onToggle, onChanged, onError }) {
  const navigate = useNavigate()
  const { areas, projects, items } = data
  const base = area ? paths.area(area.id, 'notes') : '/business/notes'
  const here = x => (area ? x.area_id === area.id : !x.area_id)
  const split = hasPhase83(areas), dumps = split ? data.dumps.filter(here) : data.dumps, meetings = data.meetings.filter(here)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(null)
  const open = data.meetings.find(m => m.id === openId)
  const nameOf = id => (id === userId ? 'You' : space.members.find(m => m.user_id === id)?.display_name || 'Someone who left')

  async function addDumps(e) {
    e.preventDefault()
    const rows = text.split('\n').map(l => l.replace(/^\s*[-*•]\s+/, '').trim()).filter(Boolean).map(body => ({ space_id: space.id, ...(split ? { area_id: area?.id || null } : {}), body: body.slice(0, 2000) }))
    if (!rows.length || busy) return
    setBusy(true)
    const { error } = await supabase.from('business_dumps').insert(rows)
    setBusy(false)
    if (error) { onError(`Couldn't save that, so it's still in the box: ${error.message}`); return }
    setText('')
    onChanged()
  }
  async function sortOut(ids) {
    const { error } = await supabase.from('business_dumps').update({ sorted_at: new Date().toISOString() }).in('id', ids)
    if (error) onError(`Couldn't clear it: ${error.message}`)
    onChanged()
  }
  async function saveMeeting(values) {
    const { data: saved, error } = editing.id
      ? await supabase.from('business_meetings').update(values).eq('id', editing.id).select().single()
      : await supabase.from('business_meetings').insert({ ...values, space_id: space.id }).select().single()
    if (error) return `Couldn't save: ${error.message}`
    setEditing(null)
    await onChanged()
    navigate(paths.meeting(saved))
    return null
  }
  async function deleteMeeting() {
    if (!confirm('Delete these meeting notes for everyone? The tasks that came out of it stay.')) return
    const { error } = await supabase.from('business_meetings').delete().eq('id', editing.id)
    if (error) { onError(`Couldn't delete it: ${error.message}`); return }
    setEditing(null)
    navigate(base)
    onChanged()
  }
  const modal = editing && <MeetingModal key={editing.id || 'new'} meeting={editing} areas={areas} projects={projects} onSave={saveMeeting} onDelete={deleteMeeting} onClose={() => setEditing(null)} />
  const finder = { space, userId, areas, items, onAdded: onChanged }

  if (open) {
    const from = items.filter(i => i.meeting_id === open.id)
    const project = projects.find(p => p.id === open.project_id)
    return (
      <>
        <button className="btn btn-ghost btn-sm mb-3" onClick={() => navigate(base)}><ChevronLeft size={13} /> All ideas & meetings</button>
        <section className="card mb-4" aria-label="Meeting">
          <div className="flex items-start justify-between gap-2 mb-3">
            <div>
              <h3>{open.title}</h3>
              <p style={{ fontSize: 12, color: 'var(--text-3)' }}>{[day(open.held_on), open.attendees, areas.find(a => a.id === open.area_id)?.name, project?.name].filter(Boolean).join(' · ')}</p>
            </div>
            <button className="btn btn-ghost btn-sm" onClick={() => setEditing(open)}><Pencil size={12} /> Edit</button>
          </div>
          {open.decisions && <><h4 className="mb-1">Decided</h4><p style={{ fontSize: 14, whiteSpace: 'pre-wrap', marginBottom: 14 }}>{open.decisions}</p></>}
          <h4 className="mb-1">Notes</h4>
          <p style={{ fontSize: 14, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: 420, overflow: 'auto' }}>{open.notes || 'No notes yet.'}</p>
        </section>
        <section className="card" aria-label="Tasks from this meeting">
          <div className="flex items-center justify-between gap-2 mb-2 wrap">
            <h3>Tasks from this meeting</h3>
            <button className="btn btn-ghost btn-sm" onClick={() => onAdd({ meeting_id: open.id, area_id: open.area_id, project_id: open.project_id })}><Plus size={13} /> Add a task</button>
          </div>
          {from.length === 0 && <p style={{ fontSize: 13, marginBottom: 10 }}>None yet.</p>}
          {from.map(i => <TaskRow key={i.id} item={i} area={areas.find(a => a.id === i.area_id)} members={space.members} brief waitingOn={[]} onToggle={onToggle} onEdit={onEdit} />)}
          {(open.notes || open.decisions) && <TaskFinder key={open.id} {...finder} label="Find tasks in the notes" text={`Decisions:\n${open.decisions}\n\nNotes:\n${open.notes}`} extra={{ meeting_id: open.id, project_id: open.project_id }} areaId={open.area_id} />}
        </section>
        {modal}
      </>
    )
  }

  return (
    <div className="business-two">
      <section className="card" aria-label="Brain dump">
        <h3>Brain dump</h3>
        <p style={{ fontSize: 13, marginBottom: 10 }}>Get it out of your head, sort it later. Each line becomes its own thought{space.members.length > 1 ? `, and everyone in ${space.name} can see them` : ''}.{split && !area && ' This one is for anything that isn\'t about one business.'}</p>
        <form onSubmit={addDumps}>
          <textarea aria-label="What's on your mind" value={text} onChange={e => setText(e.target.value)} placeholder="Ask about the spare keys" style={{ minHeight: 90 }} onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) addDumps(e) }} />
          <button className="btn btn-business btn-sm" style={{ marginTop: 8 }} disabled={!text.trim() || busy}>{busy ? 'Saving…' : 'Save'}</button>
        </form>
        {dumps.length > 0 && <h4 style={{ margin: '18px 0 4px' }}>To sort ({dumps.length})</h4>}
        {[...dumps].reverse().map(d => (
          <div key={d.id} className="flex items-start gap-2" style={{ padding: '9px 0', borderTop: '1px solid var(--border)' }}>
            <span style={{ flex: 1, minWidth: 0, fontSize: 14, overflowWrap: 'anywhere' }}>{d.body}<small style={{ display: 'block', fontSize: 12, color: 'var(--text-3)' }}>{nameOf(d.created_by)}, {format(new Date(d.created_at), 'd MMM')}</small></span>
            <button className="btn btn-xs btn-ghost" onClick={() => onAdd({ title: d.body, dump_id: d.id, area_id: d.area_id || area?.id })}><ListPlus size={12} /> Task</button>
            <button className="btn-icon" title="Keep in mind (not a task)" aria-label={`Keep in mind: ${d.body}`} onClick={() => onAdd({ title: d.body, dump_id: d.id, area_id: d.area_id || area?.id, kind: 'note' })}><Bookmark size={13} /></button>
            <button className="btn-icon" title="Clear it" aria-label={`Clear: ${d.body}`} onClick={() => sortOut([d.id])}><X size={13} /></button>
          </div>
        ))}
        {dumps.length > 0 && <TaskFinder {...finder} label={dumps.length > 1 ? 'Sort these for me' : 'Sort this for me'} text={dumps.map((d, i) => `${i + 1}. ${d.body}`).join('\n')} sources={dumps} areaId={area?.id} />}
      </section>

      <section className="card" aria-label="Meetings">
        <div className="flex items-center justify-between gap-2">
          <h3>Meetings</h3>
          <button className="btn btn-business btn-sm" disabled={!areas.length} onClick={() => setEditing({ area_id: area?.id })}><Plus size={13} /> Write up a meeting</button>
        </div>
        <p style={{ fontSize: 13, marginBottom: 10 }}>Notes, decisions and the tasks that came out of them. You can paste in a transcript.</p>
        {meetings.length === 0 && <p style={{ fontSize: 13, fontStyle: 'italic' }}>No meetings recorded yet.</p>}
        {[...meetings].reverse().map(m => {
          const from = items.filter(i => i.meeting_id === m.id), left = from.filter(i => !i.done).length
          return (
            <button key={m.id} onClick={() => navigate(paths.meeting(m))} style={{ display: 'block', width: '100%', textAlign: 'left', background: 'none', padding: '10px 0', borderTop: '1px solid var(--border)' }}>
              <span style={{ display: 'block', fontSize: 14, fontWeight: 600, color: 'var(--text)' }}>{m.title}</span>
              <span style={{ fontSize: 12, color: 'var(--text-3)' }}>{[day(m.held_on), m.attendees, from.length ? (left ? `${left} of ${from.length} tasks still open` : 'all tasks done') : 'no tasks'].filter(Boolean).join(' · ')}</span>
            </button>
          )
        })}
      </section>
      {modal}
    </div>
  )
}
