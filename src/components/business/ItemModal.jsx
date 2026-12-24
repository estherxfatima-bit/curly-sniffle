import { useState } from 'react'
import { createPortal } from 'react-dom'
import { X, Trash2 } from 'lucide-react'
import useLockBodyScroll from '../../hooks/useLockBodyScroll'
import { AREAS } from '../../lib/business'

const KINDS = [['task', 'To do'], ['note', 'Keep in mind'], ['link', 'Link']]

export default function ItemModal({ item, members, onSave, onDelete, onClose }) {
  useLockBodyScroll()
  const [form, setForm] = useState({
    area: item.area, kind: item.kind || 'task', title: item.title || '', detail: item.detail || '',
    url: item.url || '', owner_id: item.owner_id || '', due_date: item.due_date || '', pressing: !!item.pressing,
  })
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const isTask = form.kind === 'task'

  async function submit(e) {
    e.preventDefault()
    const title = form.title.trim()
    let url = form.url.trim()
    if (!title) { setError('Give it a title first.'); return }
    if (form.kind === 'link' && !url) { setError('Paste the link address.'); return }
    if (url && !/^https?:\/\//i.test(url)) url = `https://${url}`
    setSaving(true)
    const message = await onSave({
      area: form.area, kind: form.kind, title,
      detail: form.detail.trim() || null,
      url: url || null,
      owner_id: isTask ? form.owner_id || null : null,
      due_date: isTask ? form.due_date || null : null,
      pressing: isTask && form.pressing,
    })
    setSaving(false)
    if (message) setError(message)
  }

  return createPortal(
    <div className="modal-overlay" onClick={onClose}>
      <form className="modal" role="dialog" aria-label={item.id ? 'Edit item' : 'Add item'} onClick={e => e.stopPropagation()} onSubmit={submit}>
        <div className="modal-header">
          <h2>{item.id ? 'Edit' : 'Add'}</h2>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close"><X size={16} /></button>
        </div>
        <div className="flex gap-2 wrap mb-4">
          {KINDS.map(([id, label]) => (
            <button key={id} type="button" className={`btn btn-sm ${form.kind === id ? 'btn-business' : 'btn-ghost'}`} onClick={() => set('kind', id)}>{label}</button>
          ))}
        </div>
        <div className="form-group">
          <label htmlFor="bi-title">{isTask ? 'What needs doing' : form.kind === 'note' ? 'What to remember' : 'Link name'}</label>
          <input id="bi-title" autoFocus value={form.title} onChange={e => set('title', e.target.value)} />
        </div>
        <div className="flex gap-3 wrap">
          <div className="form-group" style={{ flex: 1, minWidth: 140 }}>
            <label htmlFor="bi-area">Business</label>
            <select id="bi-area" value={form.area} onChange={e => set('area', e.target.value)}>
              {AREAS.map(a => <option key={a.id} value={a.id}>{a.label}</option>)}
            </select>
          </div>
          {isTask && (
            <>
              <div className="form-group" style={{ flex: 1, minWidth: 120 }}>
                <label htmlFor="bi-owner">Who</label>
                <select id="bi-owner" value={form.owner_id} onChange={e => set('owner_id', e.target.value)}>
                  <option value="">Both</option>
                  {members.map(m => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}
                </select>
              </div>
              <div className="form-group" style={{ flex: 1, minWidth: 140 }}>
                <label htmlFor="bi-due">Due</label>
                <input id="bi-due" type="date" value={form.due_date} onChange={e => set('due_date', e.target.value)} />
              </div>
            </>
          )}
        </div>
        {isTask && (
          <label className="flex items-center gap-2 mb-4" style={{ fontSize: 13, cursor: 'pointer' }}>
            <input type="checkbox" checked={form.pressing} onChange={e => set('pressing', e.target.checked)} />
            Pressing (keep it at the top)
          </label>
        )}
        <div className="form-group">
          <label htmlFor="bi-detail">Details (optional)</label>
          <textarea id="bi-detail" value={form.detail} onChange={e => set('detail', e.target.value)} />
        </div>
        <div className="form-group">
          <label htmlFor="bi-url">{form.kind === 'link' ? 'Link address' : 'Link (optional)'}</label>
          <input id="bi-url" value={form.url} onChange={e => set('url', e.target.value)} placeholder="https://" />
        </div>
        {error && <p role="alert" style={{ color: 'var(--danger)', fontSize: 13, marginBottom: 12 }}>{error}</p>}
        <div className="flex items-center justify-between gap-2">
          {item.id ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={onDelete}><Trash2 size={13} /> Delete</button>
          ) : <span />}
          <button type="submit" className="btn btn-business" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </div>,
    document.body,
  )
}
