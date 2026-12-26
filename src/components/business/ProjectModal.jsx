import { useState } from 'react'
import { createPortal } from 'react-dom'
import { X, Trash2 } from 'lucide-react'
import useLockBodyScroll from '../../hooks/useLockBodyScroll'
import { LookPicker } from './ProjectLook'
import { CREATIVE_STEPS, PROJECT_STATUS } from '../../lib/business'

export default function ProjectModal({ project, areas, members, onSave, onDelete, onClose }) {
  useLockBodyScroll()
  const [form, setForm] = useState({
    name: project.name || '', area_id: project.area_id, brief: project.brief || '', owner_id: project.owner_id || '',
    color: project.color || null, icon: project.icon || null, status: project.status || 'active', start_date: project.start_date || '', due_date: project.due_date || '', steps: (project.workflow || []).join('\n'),
  })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const field = k => ({ id: `bp-${k}`, value: form[k], onChange: e => setForm(f => ({ ...f, [k]: e.target.value })) })

  async function submit(e) {
    e.preventDefault()
    if (!form.name.trim()) { setError('Give it a name first.'); return }
    if (form.start_date && form.due_date && form.start_date > form.due_date) { setError('The start date is after the end date.'); return }
    const { steps, ...rest } = form
    const workflow = [...new Set(steps.split('\n').map(s => s.trim()).filter(Boolean))].slice(0, 15)
    const workflow_stage = workflow.includes(project.workflow_stage) ? project.workflow_stage : workflow[0] || null
    setSaving(true)
    const message = await onSave({ ...rest, workflow, workflow_stage, name: form.name.trim(), brief: form.brief.trim(), owner_id: form.owner_id || null, start_date: form.start_date || null, due_date: form.due_date || null })
    setSaving(false)
    if (message) setError(message)
  }

  return createPortal(
    <div className="modal-overlay" onClick={onClose}>
      <form className="modal" role="dialog" aria-label={project.id ? 'Edit project' : 'New project'} onSubmit={submit} onClick={e => e.stopPropagation()} style={{ maxWidth: 560 }}>
        <div className="modal-header">
          <h2>{project.id ? 'Edit project' : 'New project'}</h2>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        <div className="form-group"><label htmlFor="bp-name">Name</label><input {...field('name')} maxLength={120} autoFocus={!project.id} /></div>
        <div className="form-group"><p className="business-field" style={{ marginTop: 0 }}>Colour and symbol</p><LookPicker value={form} area={areas.find(a => a.id === form.area_id)} onPick={look => setForm(f => ({ ...f, ...look }))} /></div>
        <div className="form-group"><label htmlFor="bp-brief">What it's for, and what finished looks like</label><textarea {...field('brief')} /></div>
        <div className="business-fields">
          <div className="form-group"><label htmlFor="bp-area_id">Business</label><select {...field('area_id')}>{areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
          <div className="form-group"><label htmlFor="bp-owner_id">Who leads it</label>
            <select {...field('owner_id')}><option value="">Not decided</option>{members.map(m => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}</select></div>
          <div className="form-group"><label htmlFor="bp-status">Status</label><select {...field('status')}>{Object.entries(PROJECT_STATUS).map(([id, s]) => <option key={id} value={id}>{s.label}</option>)}</select></div>
          <div className="form-group"><label htmlFor="bp-start_date">Start</label><input type="date" {...field('start_date')} /></div>
          <div className="form-group"><label htmlFor="bp-due_date">End</label><input type="date" {...field('due_date')} /></div>
        </div>
        <details className="business-details mb-4" open={!!form.steps}>
          <summary>Give this project its own steps</summary>
          <div className="form-group" style={{ marginTop: 8 }}><label htmlFor="bp-steps">One step per line, in order</label><textarea {...field('steps')} rows={5} /></div>
          <button type="button" className="btn btn-xs btn-ghost" onClick={() => setForm(f => ({ ...f, steps: CREATIVE_STEPS.join('\n') }))}>Use creative project steps</button>
        </details>
        {error && <p role="alert" style={{ color: 'var(--danger)', fontSize: 13, marginBottom: 12 }}>{error}</p>}
        <div className="flex items-center justify-between gap-2">
          {project.id ? <button type="button" className="btn btn-ghost btn-sm" onClick={onDelete}><Trash2 size={13} /> Delete</button> : <span />}
          <button type="submit" className="btn btn-business" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </div>,
    document.body,
  )
}
