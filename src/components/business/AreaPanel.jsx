import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { Plus, Pencil, ExternalLink, Pin } from 'lucide-react'
import { HEALTH, isPressing, sortTasks } from '../../lib/business'
import TaskRow from './TaskRow'

const SHOWN = 5

export default function AreaPanel({ area, status, items, numbers, members, ownerFilter, onSaveStatus, onSaveNumbers, onAdd, onEdit, onToggle, onToday }) {
  const [editing, setEditing] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const open = items.filter(i => i.kind === 'task' && !i.done && ownerFilter(i) && !isPressing(i)).sort(sortTasks)
  const notes = items.filter(i => i.kind === 'note' && !i.done)
  const links = items.filter(i => i.kind === 'link' && !i.done)
  const health = HEALTH[status?.health || 'on_track']
  const who = members.find(m => m.user_id === status?.updated_by)?.display_name

  return (
    <section className="card" style={{ borderTop: `3px solid ${area.color}` }} aria-label={area.label}>
      <div className="flex items-center gap-2 mb-3">
        <h2 style={{ fontSize: '1.35rem', color: area.color, flex: 1 }}>{area.label}</h2>
        <span className={`badge ${health.badge}`}>{health.label}</span>
        <button className="btn-icon" onClick={() => setEditing(v => !v)} aria-label={`Update ${area.label} status`}><Pencil size={13} /></button>
      </div>

      {editing ? (
        <StatusForm
          status={status} numbers={numbers} color={area.color}
          onCancel={() => setEditing(false)}
          onSave={async (s, n) => {
            const ok = await onSaveStatus(area.id, s)
            if (ok && await onSaveNumbers(area.id, n)) setEditing(false)
          }}
        />
      ) : (
        <>
          <p style={{ fontSize: 14, color: 'var(--text)', lineHeight: 1.5 }}>{status?.summary || 'No update yet. Tap the pencil to say where this is at.'}</p>
          {status?.focus && (
            <p style={{ fontSize: 13, marginTop: 10, padding: '8px 12px', background: area.tint, borderRadius: 'var(--radius)' }}>
              <strong style={{ color: area.color }}>Focus: </strong>{status.focus}
            </p>
          )}
          {status?.updated_at && (status.summary || status.focus) && (
            <p style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 6 }}>Updated {format(parseISO(status.updated_at), 'd MMM')}{who ? ` by ${who}` : ''}</p>
          )}
          {numbers.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(96px, 1fr))', gap: 12, marginTop: 16 }}>
              {numbers.map(n => (
                <div key={n.id} title={`Updated ${format(parseISO(n.updated_at), 'd MMM')}`}>
                  <p style={{ fontFamily: 'var(--font-serif)', fontSize: 22, fontWeight: 700, color: 'var(--text)', lineHeight: 1.2 }}>{n.value}</p>
                  <p style={{ fontSize: 11, color: 'var(--text-3)', lineHeight: 1.35 }}>{n.label}</p>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <div className="flex items-center justify-between" style={{ marginTop: 22, marginBottom: 4 }}>
        <h4>Next up</h4>
        <button className="btn btn-xs btn-ghost" onClick={() => onAdd(area.id, 'task')}><Plus size={11} /> Add</button>
      </div>
      {open.length === 0 ? (
        <p style={{ fontSize: 13, color: 'var(--text-3)', fontStyle: 'italic', padding: '6px 0' }}>Nothing else lined up.</p>
      ) : (showAll ? open : open.slice(0, SHOWN)).map(i => (
        <TaskRow key={i.id} item={i} members={members} onToggle={onToggle} onEdit={onEdit} onToday={onToday} />
      ))}
      {open.length > SHOWN && (
        <button className="btn btn-xs btn-ghost" style={{ marginTop: 8 }} onClick={() => setShowAll(v => !v)}>
          {showAll ? 'Show fewer' : `Show ${open.length - SHOWN} more`}
        </button>
      )}

      <div className="flex items-center justify-between" style={{ marginTop: 22, marginBottom: 4 }}>
        <h4>Keep in mind</h4>
        <button className="btn btn-xs btn-ghost" onClick={() => onAdd(area.id, 'note')}><Plus size={11} /> Add</button>
      </div>
      {notes.length === 0 && <p style={{ fontSize: 13, color: 'var(--text-3)', fontStyle: 'italic', padding: '6px 0' }}>Nothing noted.</p>}
      {notes.map(n => (
        <button key={n.id} onClick={() => onEdit(n)} style={{ display: 'flex', gap: 8, width: '100%', textAlign: 'left', background: 'none', padding: '7px 0', color: 'var(--text-2)', fontSize: 13, lineHeight: 1.45 }}>
          <Pin size={12} color={area.color} style={{ flexShrink: 0, marginTop: 4 }} />
          <span>{n.title}{n.detail && <span style={{ display: 'block', fontSize: 12, color: 'var(--text-3)' }}>{n.detail}</span>}</span>
        </button>
      ))}

      <div className="flex items-center gap-2 wrap" style={{ marginTop: 18 }}>
        {links.map(l => (
          <span key={l.id} className="flex items-center" style={{ border: '1px solid var(--border)', borderRadius: 20, paddingLeft: 11 }}>
            <a href={l.url} target="_blank" rel="noreferrer" className="flex items-center gap-1" style={{ fontSize: 12, color: area.color, textDecoration: 'none' }}>
              {l.title} <ExternalLink size={10} />
            </a>
            <button className="btn-icon" style={{ padding: 6 }} onClick={() => onEdit(l)} aria-label={`Edit link ${l.title}`}><Pencil size={10} /></button>
          </span>
        ))}
        <button className="btn btn-xs btn-ghost" onClick={() => onAdd(area.id, 'link')}><Plus size={11} /> Link</button>
      </div>
    </section>
  )
}

function StatusForm({ status, numbers, onSave, onCancel, color }) {
  const [form, setForm] = useState({ health: status?.health || 'on_track', summary: status?.summary || '', focus: status?.focus || '' })
  const [rows, setRows] = useState(numbers.map(n => ({ id: n.id, label: n.label, value: n.value })))
  const [saving, setSaving] = useState(false)
  const setRow = (i, patch) => setRows(rs => rs.map((r, j) => j === i ? { ...r, ...patch } : r))

  async function submit(e) {
    e.preventDefault()
    setSaving(true)
    await onSave({ health: form.health, summary: form.summary.trim(), focus: form.focus.trim() }, rows)
    setSaving(false)
  }

  return (
    <form onSubmit={submit} style={{ borderLeft: `3px solid ${color}`, paddingLeft: 14 }}>
      <div className="form-group">
        <label>How it's going</label>
        <select value={form.health} onChange={e => setForm(f => ({ ...f, health: e.target.value }))} aria-label="How it's going">
          {Object.entries(HEALTH).map(([id, h]) => <option key={id} value={id}>{h.label}</option>)}
        </select>
      </div>
      <div className="form-group">
        <label>Where we are</label>
        <textarea value={form.summary} onChange={e => setForm(f => ({ ...f, summary: e.target.value }))} aria-label="Where we are" />
      </div>
      <div className="form-group">
        <label>Focus this week</label>
        <input value={form.focus} onChange={e => setForm(f => ({ ...f, focus: e.target.value }))} aria-label="Focus this week" />
      </div>
      <div className="form-group">
        <label>Numbers (clear a row to remove it)</label>
        {rows.map((r, i) => (
          <div key={r.id || `new-${i}`} className="flex gap-2">
            <input value={r.value} onChange={e => setRow(i, { value: e.target.value })} placeholder="Value" aria-label="Value" style={{ width: 100, flexShrink: 0 }} />
            <input value={r.label} onChange={e => setRow(i, { label: e.target.value })} placeholder="What it counts" aria-label="Label" />
          </div>
        ))}
        <button type="button" className="btn btn-xs btn-ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setRows(rs => [...rs, { label: '', value: '' }])}><Plus size={11} /> Number</button>
      </div>
      <div className="flex gap-2">
        <button type="submit" className="btn btn-sm btn-business" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}
