import { useState } from 'react'
import { createPortal } from 'react-dom'
import { format } from 'date-fns'
import { X, Trash2 } from 'lucide-react'
import useLockBodyScroll from '../../hooks/useLockBodyScroll'

export default function MeetingModal({ meeting, areas, projects, onSave, onDelete, onClose }) {
  useLockBodyScroll()
  const [form, setForm] = useState({
    title: meeting.title || '', held_on: meeting.held_on || format(new Date(), 'yyyy-MM-dd'), attendees: meeting.attendees || '',
    area_id: meeting.area_id || '', project_id: meeting.project_id || '', decisions: meeting.decisions || '', notes: meeting.notes || '',
  })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const field = k => ({ id: `bm-${k}`, value: form[k], onChange: e => setForm(f => ({ ...f, [k]: e.target.value })) })
  const written = Object.keys(form).some(k => k !== 'held_on' && form[k] !== (meeting[k] || ''))
  const close = () => { if (!written || confirm('Close without saving these notes?')) onClose() }

  async function submit(e) {
    e.preventDefault()
    if (!form.title.trim() || !form.held_on) { setError('Give it a name and a date first.'); return }
    setSaving(true)
    const message = await onSave({ ...form, title: form.title.trim(), attendees: form.attendees.trim(), notes: form.notes.trim(), decisions: form.decisions.trim(), area_id: form.area_id || null, project_id: form.project_id || null })
    setSaving(false)
    if (message) setError(message)
  }

  return createPortal(
    <div className="modal-overlay" onClick={close}>
      <form className="modal" role="dialog" aria-label={meeting.id ? 'Edit meeting' : 'Write up a meeting'} onSubmit={submit} onClick={e => e.stopPropagation()} style={{ maxWidth: 620 }}>
        <div className="modal-header">
          <h2>{meeting.id ? 'Edit meeting' : 'Write up a meeting'}</h2>
          <button type="button" className="btn-icon" onClick={close} aria-label="Close"><X size={16} /></button>
        </div>
        <div className="form-group"><label htmlFor="bm-title">What it was about</label><input {...field('title')} maxLength={160} autoFocus={!meeting.id} /></div>
        <div className="business-fields">
          <div className="form-group"><label htmlFor="bm-held_on">Date</label><input type="date" {...field('held_on')} /></div>
          <div className="form-group"><label htmlFor="bm-attendees">Who was there</label><input {...field('attendees')} /></div>
          <div className="form-group"><label htmlFor="bm-area_id">Which business</label><select {...field('area_id')}><option value="">All of them</option>{areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
          {projects.length > 0 && <div className="form-group"><label htmlFor="bm-project_id">Project</label><select {...field('project_id')}><option value="">No project</option>{projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>}
        </div>
        <div className="form-group"><label htmlFor="bm-notes">Notes, or paste a transcript</label><textarea {...field('notes')} maxLength={200000} style={{ minHeight: 170 }} /></div>
        <div className="form-group"><label htmlFor="bm-decisions">What you decided</label><textarea {...field('decisions')} style={{ minHeight: 70 }} /></div>
        {error && <p role="alert" style={{ color: 'var(--danger)', fontSize: 13, marginBottom: 10 }}>{error}</p>}
        <div className="flex items-center gap-2">
          {meeting.id && <button type="button" className="btn btn-ghost btn-sm" onClick={onDelete}><Trash2 size={13} /> Delete</button>}
          <span style={{ flex: 1 }} />
          <button type="button" className="btn btn-ghost" onClick={close}>Cancel</button>
          <button className="btn btn-business" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </div>,
    document.body,
  )
}
