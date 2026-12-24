import { useState } from 'react'
import { createPortal } from 'react-dom'
import { format } from 'date-fns'
import { X, Plus, Trash2, Pencil } from 'lucide-react'
import useLockBodyScroll from '../../hooks/useLockBodyScroll'

const blankTask = () => ({ title: '', day: 0 })

// Reusable checklists: pick one, give it a name and a start date, and its tasks
// become a new project with the dates worked out.
export default function TemplatesModal({ templates, areaName, onUse, onSave, onDelete, onClose }) {
  useLockBodyScroll()
  const [editing, setEditing] = useState(null)
  const [using, setUsing] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function run(fn) {
    setBusy(true)
    const message = await fn()
    setBusy(false)
    setError(message || '')
    return !message
  }

  async function save(e) {
    e.preventDefault()
    const tasks = editing.tasks.filter(t => t.title.trim()).map(t => ({ ...t, title: t.title.trim(), day: Number(t.day) || 0 }))
    if (!editing.name.trim() || !tasks.length) { setError('Add a name and at least one task.'); return }
    if (await run(() => onSave({ id: editing.id, name: editing.name.trim(), tasks }))) setEditing(null)
  }
  async function use(e) {
    e.preventDefault()
    if (await run(() => onUse(using.template, { label: using.label.trim() || using.template.name, start: using.start }))) onClose()
  }
  const setTask = (i, patch) => setEditing(t => ({ ...t, tasks: t.tasks.map((x, j) => (j === i ? { ...x, ...patch } : x)) }))

  return createPortal(
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" role="dialog" aria-label="Templates" onClick={e => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{editing ? 'Template' : using ? using.template.name : 'Templates'}</h2>
          <button className="btn-icon" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        {editing ? (
          <form onSubmit={save}>
            <div className="form-group"><label htmlFor="t-name">Name</label><input id="t-name" value={editing.name} onChange={e => setEditing(t => ({ ...t, name: e.target.value }))} placeholder="New client" /></div>
            <div className="form-group">
              <label>Tasks, and how many days after the start each is due</label>
              {editing.tasks.map((t, i) => (
                <div key={i} className="flex gap-2">
                  <input value={t.title} onChange={e => setTask(i, { title: e.target.value })} placeholder="Task" aria-label={`Task ${i + 1}`} />
                  <input type="number" min="0" value={t.day} onChange={e => setTask(i, { day: e.target.value })} aria-label={`Task ${i + 1} days`} style={{ width: 76, flexShrink: 0 }} />
                  <button type="button" className="btn-icon" aria-label={`Remove task ${i + 1}`} onClick={() => setEditing(x => ({ ...x, tasks: x.tasks.filter((_, j) => j !== i) }))}><X size={12} /></button>
                </div>
              ))}
              <button type="button" className="btn btn-xs btn-ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setEditing(t => ({ ...t, tasks: [...t.tasks, blankTask()] }))}><Plus size={11} /> Task</button>
            </div>
            {error && <p role="alert" style={{ color: 'var(--danger)', fontSize: 13 }}>{error}</p>}
            <div className="flex gap-2"><button type="submit" className="btn btn-business btn-sm" disabled={busy}>Save template</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing(null)}>Cancel</button></div>
          </form>
        ) : using ? (
          <form onSubmit={use}>
            <p style={{ fontSize: 13, marginBottom: 14 }}>Makes a project in {areaName} with {using.template.tasks.length} tasks, dated from the day you pick.</p>
            <div className="form-group"><label htmlFor="u-label">What is this for</label><input id="u-label" autoFocus value={using.label} onChange={e => setUsing(u => ({ ...u, label: e.target.value }))} placeholder="Client or job name" /></div>
            <div className="form-group"><label htmlFor="u-start">Start date</label><input id="u-start" type="date" required value={using.start} onChange={e => setUsing(u => ({ ...u, start: e.target.value }))} /></div>
            {error && <p role="alert" style={{ color: 'var(--danger)', fontSize: 13 }}>{error}</p>}
            <div className="flex gap-2"><button type="submit" className="btn btn-business btn-sm" disabled={busy}>Make project</button><button type="button" className="btn btn-ghost btn-sm" onClick={() => setUsing(null)}>Back</button></div>
          </form>
        ) : (
          <>
            {templates.length === 0 && <p style={{ fontSize: 13, fontStyle: 'italic', marginBottom: 12 }}>No templates yet. Make one for anything you do more than once.</p>}
            {templates.map(t => (
              <div key={t.id} className="flex items-center gap-2" style={{ padding: '9px 0', borderBottom: '1px solid var(--border)' }}>
                <span style={{ flex: 1, fontSize: 14, color: 'var(--text)' }}>{t.name} <span style={{ fontSize: 11, color: 'var(--text-3)' }}>· {t.tasks.length} tasks</span></span>
                <button className="btn btn-xs btn-business" onClick={() => setUsing({ template: t, label: '', start: format(new Date(), 'yyyy-MM-dd') })}>Use</button>
                <button className="btn-icon" aria-label={`Edit ${t.name}`} onClick={() => setEditing({ ...t })}><Pencil size={12} /></button>
                <button className="btn-icon" aria-label={`Delete ${t.name}`} onClick={() => confirm(`Delete the ${t.name} template?`) && run(() => onDelete(t))}><Trash2 size={12} /></button>
              </div>
            ))}
            {error && <p role="alert" style={{ color: 'var(--danger)', fontSize: 13 }}>{error}</p>}
            <button className="btn btn-sm btn-ghost" style={{ marginTop: 14 }} onClick={() => setEditing({ name: '', tasks: [blankTask(), blankTask(), blankTask()] })}><Plus size={12} /> New template</button>
          </>
        )}
      </div>
    </div>,
    document.body,
  )
}
