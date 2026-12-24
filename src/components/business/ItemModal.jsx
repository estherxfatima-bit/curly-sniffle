import { useState } from 'react'
import { createPortal } from 'react-dom'
import { X, Trash2, Plus, Check } from 'lucide-react'
import useLockBodyScroll from '../../hooks/useLockBodyScroll'
import { EFFORT, STAGES, REPEATS, wouldLoop, sortTasks } from '../../lib/business'
import { PRIORITY_LEVELS, PRIORITY_LABELS } from '../../lib/constants'
import { ItemComments, ItemFiles } from './ItemExtras'

const KINDS = [['task', 'To do'], ['note', 'Keep in mind'], ['link', 'Link']]

export default function ItemModal({ item, areas, members, items, blockers, sections, projects, labels, onNewSection, onSave, onDelete, onClose, onCommented }) {
  useLockBodyScroll()
  const [form, setForm] = useState({
    area_id: item.area_id, kind: item.kind || 'task', title: item.title || '', detail: item.detail || '',
    url: item.url || '', owner_id: item.owner_id || '', start_date: item.start_date || '', due_date: item.due_date || '',
    priority_level: item.priority_level || '', stage: item.stage || 'todo', section_id: item.section_id || '', project_id: item.project_id || '', labels: item.labels || [], repeats: item.repeats || '', effort: item.effort || '', follow_up_date: item.follow_up_date || '', collaborator_ids: item.collaborator_ids || [],
    is_milestone: !!item.is_milestone, subtasks: item.subtasks || [],
  })
  const [blockedBy, setBlockedBy] = useState(blockers.filter(b => b.item_id === item.id).map(b => b.blocked_by))
  const [newSub, setNewSub] = useState('')
  const [newLabel, setNewLabel] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const isTask = form.kind === 'task'
  const withNewLabel = () => { const l = newLabel.trim(); return l && !form.labels.includes(l) ? [...form.labels, l] : form.labels }
  const addLabel = () => { set('labels', withNewLabel()); setNewLabel('') }
  const canBlock = items.filter(i => i.kind === 'task' && !i.done && i.id !== item.id && !blockedBy.includes(i.id) && !(item.id && wouldLoop(item.id, i.id, blockers))).sort(sortTasks)

  const withNewSub = () => (newSub.trim() ? [...form.subtasks, { id: crypto.randomUUID(), text: newSub.trim(), complete: false }] : form.subtasks)
  const addSub = () => { set('subtasks', withNewSub()); setNewSub('') }

  async function submit(e) {
    e.preventDefault()
    const title = form.title.trim()
    let url = form.url.trim()
    if (!title) { setError('Give it a title first.'); return }
    if (form.kind === 'link' && !url) { setError('Paste the link address.'); return }
    if (isTask && form.start_date && form.due_date && form.start_date > form.due_date) { setError('The start date is after the due date.'); return }
    if (url && !/^https?:\/\//i.test(url)) url = `https://${url}`
    setSaving(true)
    const task = v => (isTask ? v : null)
    const message = await onSave({
      area_id: form.area_id, kind: form.kind, title,
      detail: form.detail.trim() || null, url: url || null,
      owner_id: task(form.owner_id || null), start_date: task(form.start_date || null), due_date: task(form.due_date || null),
      project_id: form.project_id || null, section_id: task(form.section_id || null), priority_level: task(form.priority_level || null), labels: isTask ? withNewLabel() : [], repeats: task(form.repeats || null),
      effort: task(form.effort || null), follow_up_date: task(form.follow_up_date || null), collaborator_ids: isTask ? form.collaborator_ids.filter(id => id !== form.owner_id) : [],
      is_milestone: isTask && form.is_milestone,
      stage: isTask ? form.stage : 'todo', subtasks: isTask ? withNewSub() : [],
    }, isTask ? blockedBy : [])
    setSaving(false)
    if (message) setError(message)
  }

  return createPortal(
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" role="dialog" aria-label={item.id ? 'Edit item' : 'Add item'} onClick={e => e.stopPropagation()} style={{ maxWidth: 620 }}>
        <form onSubmit={submit}>
          <div className="modal-header">
            <h2>{item.id ? 'Edit' : 'Add'}</h2>
            <button type="button" className="btn-icon" onClick={onClose} aria-label="Close"><X size={16} /></button>
          </div>
          {!item.id && (
            <div className="flex gap-2 wrap mb-4">
              {KINDS.map(([id, label]) => (
                <button key={id} type="button" className={`btn btn-sm ${form.kind === id ? 'btn-business' : 'btn-ghost'}`} onClick={() => set('kind', id)}>{label}</button>
              ))}
            </div>
          )}
          <Field id="bi-title" label={isTask ? 'What needs doing' : form.kind === 'note' ? 'What to remember' : 'Link name'}>
            <input id="bi-title" autoFocus={!item.id} value={form.title} onChange={e => set('title', e.target.value)} />
          </Field>
          <div className="business-fields">
            <Field id="bi-area" label="Area">
              <select id="bi-area" value={form.area_id} onChange={e => setForm(f => ({ ...f, area_id: e.target.value, section_id: '' }))}>
                {areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </Field>
            {projects.length > 0 && (
              <Field id="bi-project" label="Project">
                <select id="bi-project" value={form.project_id} onChange={e => set('project_id', e.target.value)}>
                  <option value="">No project</option>
                  {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </Field>
            )}
            {isTask && <>
              <Field id="bi-owner" label="Owner">
                <select id="bi-owner" value={form.owner_id} onChange={e => set('owner_id', e.target.value)}>
                  <option value="">No owner</option>
                  {members.map(m => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}
                </select>
              </Field>
              <Field id="bi-stage" label="Stage">
                <select id="bi-stage" value={form.stage} onChange={e => set('stage', e.target.value)}>
                  {STAGES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </Field>
              <Field id="bi-priority" label="Priority">
                <select id="bi-priority" value={form.priority_level} onChange={e => set('priority_level', e.target.value)}>
                  <option value="">No priority</option>
                  {PRIORITY_LEVELS.map(p => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}
                </select>
              </Field>
              <Field id="bi-effort" label="Effort">
                <select id="bi-effort" value={form.effort} onChange={e => set('effort', e.target.value)}>
                  <option value="">Not sized</option>
                  {Object.entries(EFFORT).map(([id, x]) => <option key={id} value={id}>{x.label}, {x.hint}</option>)}
                </select>
              </Field>
              {(form.stage === 'waiting' || blockedBy.length > 0 || form.follow_up_date) && <Field id="bi-follow" label="Follow up on"><input id="bi-follow" type="date" value={form.follow_up_date} onChange={e => set('follow_up_date', e.target.value)} /></Field>}
              <Field id="bi-section" label="Section">
                <select id="bi-section" value={form.section_id} onChange={async e => {
                  if (e.target.value !== 'new') { set('section_id', e.target.value); return }
                  const id = await onNewSection(form.area_id)
                  if (id) set('section_id', id)
                }}>
                  <option value="">No section</option>
                  {sections.filter(s => s.area_id === form.area_id).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  <option value="new">+ New section…</option>
                </select>
              </Field>
              <Field id="bi-start" label="Start"><input id="bi-start" type="date" value={form.start_date} onChange={e => set('start_date', e.target.value)} /></Field>
              <Field id="bi-due" label="Due"><input id="bi-due" type="date" value={form.due_date} onChange={e => set('due_date', e.target.value)} /></Field>
              <Field id="bi-repeat" label="Repeats">
                <select id="bi-repeat" value={form.repeats} onChange={e => set('repeats', e.target.value)}>
                  {REPEATS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </Field>
            </>}
          </div>
          {isTask && <>
            <Field id="bi-label" label="Labels, such as Finance or a property">
              <div className="flex gap-2 wrap">
                {form.labels.map(l => <button key={l} type="button" className="btn btn-xs btn-ghost" aria-label={`Remove label ${l}`} onClick={() => set('labels', form.labels.filter(x => x !== l))}>{l} <X size={10} /></button>)}
              </div>
              <div className="flex gap-2">
                <input id="bi-label" list="bi-labels" value={newLabel} onChange={e => setNewLabel(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addLabel() } }} placeholder="Add a label" style={{ padding: '6px 10px', fontSize: 13 }} />
                <button type="button" className="btn btn-xs btn-ghost" onClick={addLabel} aria-label="Add label"><Plus size={12} /></button>
              </div>
              <datalist id="bi-labels">{labels.map(l => <option key={l} value={l} />)}</datalist>
            </Field>
            {members.length > 1 && (
              <div className="flex gap-3 wrap mb-4" role="group" aria-label="Also helping" style={{ fontSize: 13 }}>
                <span>Also helping:</span>
                {members.filter(m => m.user_id !== form.owner_id).map(m => <label key={m.user_id} className="flex items-center gap-1"><input type="checkbox" checked={form.collaborator_ids.includes(m.user_id)} onChange={e => set('collaborator_ids', e.target.checked ? [...form.collaborator_ids, m.user_id] : form.collaborator_ids.filter(x => x !== m.user_id))} /> {m.display_name}</label>)}
              </div>
            )}
            <div className="flex gap-4 wrap mb-4">
              <label className="flex items-center gap-2" style={{ fontSize: 13, cursor: 'pointer' }}><input type="checkbox" checked={form.is_milestone} onChange={e => set('is_milestone', e.target.checked)} /> Milestone</label>
            </div>
            <Field id="bi-sub" label="Subtasks">
              {form.subtasks.map(s => (
                <div key={s.id} className="flex items-center gap-2">
                  <button type="button" className={`toggle-dot ${s.complete ? 'done' : ''}`} style={{ padding: 0 }} aria-label={`${s.complete ? 'Reopen' : 'Tick'} ${s.text}`}
                    onClick={() => set('subtasks', form.subtasks.map(x => x.id === s.id ? { ...x, complete: !x.complete } : x))}>{s.complete && <Check size={11} color="#fff" strokeWidth={3} />}</button>
                  <input value={s.text} aria-label="Subtask" onChange={e => set('subtasks', form.subtasks.map(x => x.id === s.id ? { ...x, text: e.target.value } : x))} style={{ padding: '5px 9px', fontSize: 13 }} />
                  <button type="button" className="btn-icon" aria-label={`Remove ${s.text}`} onClick={() => set('subtasks', form.subtasks.filter(x => x.id !== s.id))}><X size={12} /></button>
                </div>
              ))}
              <div className="flex gap-2">
                <input id="bi-sub" value={newSub} onChange={e => setNewSub(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addSub() } }} placeholder="Add a subtask" style={{ padding: '6px 10px', fontSize: 13 }} />
                <button type="button" className="btn btn-xs btn-ghost" onClick={addSub} aria-label="Add subtask"><Plus size={12} /></button>
              </div>
            </Field>
            <Field id="bi-block" label="Can't be finished until">
              {blockedBy.map(id => (
                <div key={id} className="flex items-center gap-2" style={{ fontSize: 13 }}>
                  <span style={{ flex: 1 }}>{items.find(i => i.id === id)?.title}</span>
                  <button type="button" className="btn-icon" aria-label="Remove link" onClick={() => setBlockedBy(prev => prev.filter(x => x !== id))}><X size={12} /></button>
                </div>
              ))}
              <select id="bi-block" value="" onChange={e => e.target.value && setBlockedBy(prev => [...prev, e.target.value])}>
                <option value="">Pick a task that has to be done first</option>
                {canBlock.map(i => <option key={i.id} value={i.id}>{i.title}</option>)}
              </select>
            </Field>
          </>}
          <Field id="bi-detail" label="Details (optional)"><textarea id="bi-detail" value={form.detail} onChange={e => set('detail', e.target.value)} /></Field>
          <Field id="bi-url" label={form.kind === 'link' ? 'Link address' : 'Link (optional)'}><input id="bi-url" value={form.url} onChange={e => set('url', e.target.value)} placeholder="https://" />{form.kind === 'link' && <p style={{ fontSize: 12, marginTop: 4 }}>Google Docs, Sheets, Slides, Forms and Drive links open inside the app. Only people the file is shared with can see it.</p>}</Field>
          {error && <p role="alert" style={{ color: 'var(--danger)', fontSize: 13, marginBottom: 12 }}>{error}</p>}
          <div className="flex items-center justify-between gap-2">
            {item.id ? <button type="button" className="btn btn-ghost btn-sm" onClick={onDelete}><Trash2 size={13} /> Delete</button> : <span />}
            <button type="submit" className="btn btn-business" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
          </div>
        </form>
        {item.id && isTask && (
          <div style={{ borderTop: '1px solid var(--border)', marginTop: 24, paddingTop: 18 }}>
            <ItemFiles item={item} />
            <ItemComments item={item} members={members} onCommented={onCommented} />
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}

function Field({ id, label, children }) {
  return <div className="form-group" style={{ minWidth: 0 }}><label htmlFor={id}>{label}</label>{children}</div>
}
