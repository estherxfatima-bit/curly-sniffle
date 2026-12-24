import { useState } from 'react'
import { Plus } from 'lucide-react'
import { HEALTH } from '../../lib/business'

export default function StatusForm({ area, numbers, onSave, onCancel }) {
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
    <form onSubmit={submit} className="business-form">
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
