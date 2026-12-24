import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { Plus, Pencil, ExternalLink, Pin } from 'lucide-react'
import { Link } from 'react-router-dom'
import { HEALTH, areaStyle, googleEmbed } from '../../lib/business'

// Everything about one part of the business.
export default function AreaDetail({ area, items, numbers, members, money, tasks, projects, outcomes, sources, blocked, onSaveStatus, onSaveNumbers, onAdd, onEdit }) {
  const [editing, setEditing] = useState(false)
  const notes = items.filter(i => i.kind === 'note')
  const links = items.filter(i => i.kind === 'link')
  const health = HEALTH[area.health]
  const style = areaStyle(area)
  const who = members.find(m => m.user_id === area.updated_by)?.display_name

  return (
    <div className="mb-5" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 20 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))', gap: 20, alignItems: 'start' }}>
        <section className="card" style={{ borderTop: `3px solid ${style.color}` }} aria-label="Where we are">
          <div className="flex items-center gap-2 mb-3">
            <h3 style={{ flex: 1 }}>Where we are</h3>
            <span className={`badge ${health.badge}`}>{health.label}</span>
            <button className="btn-icon" onClick={() => setEditing(v => !v)} aria-label={`Update ${area.name} status`}><Pencil size={13} /></button>
          </div>
          {editing ? (
            <StatusForm
              area={area} numbers={numbers} color={style.color}
              onCancel={() => setEditing(false)}
              onSave={async (s, n) => {
                const ok = await onSaveStatus(area.id, s)
                if (ok && await onSaveNumbers(area.id, n)) setEditing(false)
              }}
            />
          ) : (
            <>
              <p style={{ fontSize: 14, color: 'var(--text)', lineHeight: 1.5 }}>{area.summary || 'No update yet. Tap the pencil to say where this is at.'}</p>
              {area.focus && (
                <p style={{ fontSize: 13, marginTop: 10, padding: '8px 12px', background: style.tint, borderRadius: 'var(--radius)' }}>
                  <strong style={{ color: style.color }}>Focus: </strong>{area.focus}
                </p>
              )}
              {numbers.length > 0 && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))', gap: 14, marginTop: 16 }}>
                  {numbers.map(n => (
                    <div key={n.id} title={`Updated ${format(parseISO(n.updated_at), 'd MMM')}`}>
                      <p style={{ fontFamily: 'var(--font-serif)', fontSize: 24, fontWeight: 700, color: 'var(--text)', lineHeight: 1.2 }}>{n.value}</p>
                      <p style={{ fontSize: 11, color: 'var(--text-3)', lineHeight: 1.35 }}>{n.label}{n.source_id && ' · from the sheet'}</p>
                    </div>
                  ))}
                </div>
              )}
              {area.updated_at && <p style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 12 }}>Updated {format(parseISO(area.updated_at), 'd MMM')}{who ? ` by ${who}` : ''}</p>}
            </>
          )}
        </section>
        {money}
      </div>
      {tasks}
      {blocked}
      {outcomes}
      {sources}
      {projects}
      <section className="card" aria-label="Keep in mind">
        <div className="flex items-center justify-between mb-2">
          <h3>Keep in mind</h3>
          <button className="btn btn-xs btn-ghost" onClick={() => onAdd('note')}><Plus size={11} /> Add</button>
        </div>
        {notes.length === 0 && <p style={{ fontSize: 13, fontStyle: 'italic', padding: '6px 0' }}>Nothing noted.</p>}
        {notes.map(n => (
          <button key={n.id} onClick={() => onEdit(n)} style={{ display: 'flex', gap: 8, width: '100%', textAlign: 'left', background: 'none', padding: '7px 0', color: 'var(--text-2)', fontSize: 13, lineHeight: 1.45 }}>
            <Pin size={12} color={style.color} style={{ flexShrink: 0, marginTop: 4 }} />
            <span>{n.title}{n.detail && <span style={{ display: 'block', fontSize: 12, color: 'var(--text-3)' }}>{n.detail}</span>}</span>
          </button>
        ))}
        <div className="flex items-center gap-2 wrap" style={{ marginTop: 14 }}>
          {links.map(l => (
            <span key={l.id} className="flex items-center" style={{ border: '1px solid var(--border)', borderRadius: 20, paddingLeft: 11 }}>
              {googleEmbed(l.url)
                ? <Link to={`/business/docs?id=${l.id}`} style={{ fontSize: 12, color: style.color, textDecoration: 'none' }}>{l.title}</Link>
                : <a href={l.url} target="_blank" rel="noreferrer" className="flex items-center gap-1" style={{ fontSize: 12, color: style.color, textDecoration: 'none' }}>{l.title} <ExternalLink size={10} /></a>}
              <button className="btn-icon" style={{ padding: 6 }} onClick={() => onEdit(l)} aria-label={`Edit link ${l.title}`}><Pencil size={10} /></button>
            </span>
          ))}
          <button className="btn btn-xs btn-ghost" onClick={() => onAdd('link')}><Plus size={11} /> Link</button>
        </div>
      </section>
    </div>
  )
}

function StatusForm({ area, numbers, onSave, onCancel, color }) {
  const [form, setForm] = useState({ health: area.health, summary: area.summary, focus: area.focus })
  const [rows, setRows] = useState(numbers.map(n => ({ id: n.id, label: n.label, value: n.value, live: !!n.source_id })))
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
            <input value={r.value} disabled={r.live} title={r.live ? 'Read from the linked sheet' : undefined} onChange={e => setRow(i, { value: e.target.value })} placeholder="Value" aria-label="Value" style={{ width: 100, flexShrink: 0 }} />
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
