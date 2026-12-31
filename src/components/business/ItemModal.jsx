import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, Trash2, Plus, Check, ExternalLink } from 'lucide-react'
import useLockBodyScroll from '../../hooks/useLockBodyScroll'
import { EFFORT, STAGES, REPEATS, paths, roomVars, wouldLoop, sortTasks } from '../../lib/business'
import { PRIORITY_LEVELS, PRIORITY_LABELS } from '../../lib/constants'
import { guessRole, roleOn, rolesOf, withRole } from '../../lib/businessRoles'
import Nudge from '../shared/Nudge'
import { ItemActivity, ItemComments, ItemFiles } from './ItemExtras'

const KINDS = [['task', 'To do'], ['note', 'Keep in mind'], ['link', 'Link']]

export default function ItemModal({ item, areas, members, items, blockers, sections, projects, labels, onNewSection, onSave, onDelete, onClose, onCommented, userId }) {
  useLockBodyScroll()
  const [start] = useState(() => ({
    area_id: item.area_id, kind: item.kind || 'task', title: item.title || '', detail: item.detail || '',
    url: item.url || '', owner_id: item.owner_id || '', start_date: item.start_date || '', due_date: item.due_date || '',
    priority_level: item.priority_level || '', stage: item.stage || 'todo', section_id: item.section_id || '', project_id: item.project_id || '', labels: item.labels || [], repeats: item.repeats || '', effort: item.effort || '', follow_up_date: item.follow_up_date || '', collaborator_ids: item.collaborator_ids || [],
    is_milestone: !!item.is_milestone, subtasks: item.subtasks || [],
  }))
  const [form, setForm] = useState(start)
  const [wasBlockedBy] = useState(() => blockers.filter(b => b.item_id === item.id).map(b => b.blocked_by))
  const [blockedBy, setBlockedBy] = useState(wasBlockedBy)
  const [newSub, setNewSub] = useState('')
  const [newLabel, setNewLabel] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const isTask = form.kind === 'task'
  // A new task's kind of work is guessed from its title, until someone picks one.
  const [guessing, setGuessing] = useState(!item.id)
  // Each business has its own people for each kind of work.
  const rolesIn = id => rolesOf(areas.find(a => a.id === id))
  const guess = f => (guessing && f.kind === 'task' ? { ...f, ...withRole(f, guessRole(rolesIn(f.area_id), f.title), rolesIn(f.area_id)) } : f)
  const setTitle = title => setForm(f => {
    const next = { ...f, title }, now = rolesIn(f.area_id)
    return guessRole(now, title)?.name === roleOn(now, f.labels)?.name ? next : guess(next)
  })
  const moveTo = area_id => setForm(f => guess({ ...f, ...withRole(f, null, rolesIn(f.area_id)), area_id, section_id: '' }))
  const roles = rolesIn(form.area_id), role = roleOn(roles, form.labels)
  const pickRole = name => { setGuessing(false); setForm(f => ({ ...f, ...withRole(f, roles.find(r => r.name === name) || null, roles) })) }
  const panel = !!item.id && isTask // an existing task opens beside the page; anything else is a small box
  const more = !!(form.section_id || form.start_date || form.repeats || form.effort || form.labels.length || form.is_milestone || form.collaborator_ids.length || form.url)
  const [showMore] = useState(more && !!item.id)
  const withNewLabel = () => { const l = newLabel.trim(); return l && !form.labels.includes(l) ? [...form.labels, l] : form.labels }
  const addLabel = () => { set('labels', withNewLabel()); setNewLabel('') }
  const canBlock = items.filter(i => i.kind === 'task' && !i.done && i.id !== item.id && !blockedBy.includes(i.id) && !(item.id && wouldLoop(item.id, i.id, blockers))).sort(sortTasks)

  const withNewSub = () => (newSub.trim() ? [...form.subtasks, { id: crypto.randomUUID(), text: newSub.trim(), complete: false }] : form.subtasks)
  const addSub = () => { set('subtasks', withNewSub()); setNewSub('') }

  const changed = JSON.stringify([form, blockedBy]) !== JSON.stringify([start, wasBlockedBy]) || newSub.trim() || newLabel.trim()
  const close = () => { if (!changed || confirm('Close without saving your changes?')) onClose() }
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  async function submit(e, stage = form.stage) {
    e?.preventDefault()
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
      stage: isTask ? stage : 'todo', subtasks: isTask ? withNewSub() : [],
    }, isTask ? blockedBy : [])
    setSaving(false)
    if (message) setError(message)
  }

  const area = areas.find(a => a.id === form.area_id)
  const select = (k, label, options, onChange) => (
    <Field id={`bi-${k[0]}`} label={label}><select id={`bi-${k[0]}`} value={form[k[1]]} onChange={onChange || (e => set(k[1], e.target.value))}>{options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></Field>
  )

  return createPortal(
    <div className={`modal-overlay ${panel ? 'business-side' : ''}`} style={roomVars(area)} onClick={close}>
      <div className="modal business-item" role="dialog" aria-modal="true" aria-label={item.id ? item.title : 'Add item'} onClick={e => e.stopPropagation()}>
        <div className="business-item-top">
          {panel ? (
            <button type="button" className={`btn btn-sm ${form.stage === 'done' ? 'btn-business' : 'btn-ghost'}`} disabled={saving} onClick={() => submit(null, form.stage === 'done' ? 'todo' : 'done')}><Check size={14} /> {form.stage === 'done' ? 'Done. Reopen it' : 'Mark as done'}</button>
          ) : <h2>{item.id ? 'Edit' : 'Add'}</h2>}
          <button type="button" className="btn-icon" style={{ marginLeft: 'auto' }} onClick={close} aria-label="Close"><X size={18} /></button>
        </div>
        <div className="business-item-body">
          <form id="bi-form" className="business-form" onSubmit={submit}>
            {!item.id && (
              <div className="flex gap-2 wrap mb-4">
                {KINDS.map(([id, label]) => (
                  <button key={id} type="button" className={`btn btn-sm ${form.kind === id ? 'btn-business' : 'btn-ghost'}`} onClick={() => set('kind', id)}>{label}</button>
                ))}
              </div>
            )}
            {panel
              ? <textarea id="bi-title" className="business-item-title" aria-label="What needs doing" rows={1} value={form.title} onChange={e => set('title', e.target.value.replace(/\n/g, ' '))} onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }} />
              : <Field id="bi-title" label={isTask ? 'What needs doing' : form.kind === 'note' ? 'What to remember' : 'Link name'}><input id="bi-title" autoFocus value={form.title} onChange={e => setTitle(e.target.value)} /></Field>}
            {form.kind === 'link' && <Field id="bi-url" label="Link address"><input id="bi-url" value={form.url} onChange={e => set('url', e.target.value)} placeholder="https://" /><p style={{ fontSize: 13 }}>Google Docs, Sheets, Slides, Forms and Drive links open inside the app. Only people the file is shared with can see it.</p></Field>}
            {item.asked_by && item.stage !== 'done' && <p className="business-asked">{members.find(m => m.user_id === item.asked_by)?.display_name || 'Someone'} asked {members.find(m => m.user_id === item.owner_id)?.display_name} to do this. No answer yet.</p>}
            {panel && item.owner_id && item.owner_id !== userId && item.stage !== 'done' && <Nudge to={item.owner_id} name={members.find(m => m.user_id === item.owner_id)?.display_name} about={item.title} link={paths.task(item)} label={`Nudge ${members.find(m => m.user_id === item.owner_id)?.display_name || 'them'}`} />}
            <div className="business-fields">
              {isTask && roles.length > 0 && <Field id="bi-role" label="Kind of work"><select id="bi-role" value={role?.name || ''} onChange={e => pickRole(e.target.value)}><option value="">Not set</option>{roles.map(r => <option key={r.name} value={r.name}>{r.name}</option>)}</select></Field>}
              {isTask && <>
                {select(['owner', 'owner_id'], 'Who', [['', 'No owner'], ...members.map(m => [m.user_id, m.display_name])])}
                <Field id="bi-due" label="Due"><input id="bi-due" type="date" value={form.due_date} onChange={e => set('due_date', e.target.value)} /></Field>
                {select(['stage', 'stage'], 'Stage', STAGES)}
                {select(['priority', 'priority_level'], 'Priority', [['', 'No priority'], ...PRIORITY_LEVELS.map(p => [p, PRIORITY_LABELS[p]])])}
                {(form.stage === 'waiting' || blockedBy.length > 0 || form.follow_up_date) && <Field id="bi-follow" label="Follow up on"><input id="bi-follow" type="date" value={form.follow_up_date} onChange={e => set('follow_up_date', e.target.value)} /></Field>}
              </>}
              {select(['area', 'area_id'], 'Business', areas.map(a => [a.id, a.name]), e => moveTo(e.target.value))}
              {projects.length > 0 && select(['project', 'project_id'], 'Project', [['', 'No project'], ...projects.map(p => [p.id, p.name])])}
            </div>
            <Field id="bi-detail" label={form.kind === 'task' ? 'Details' : 'Details (optional)'}><textarea id="bi-detail" value={form.detail} onChange={e => set('detail', e.target.value)} placeholder={isTask ? 'Anything the other person would need to know' : ''} /></Field>
            {isTask && <>
              <Field id="bi-sub" label="Subtasks">
                {form.subtasks.map(s => (
                  <div key={s.id} className="flex items-center gap-2">
                    <button type="button" className={`toggle-dot ${s.complete ? 'done' : ''}`} style={{ padding: 0 }} aria-label={`${s.complete ? 'Reopen' : 'Tick'} ${s.text}`}
                      onClick={() => set('subtasks', form.subtasks.map(x => x.id === s.id ? { ...x, complete: !x.complete } : x))}>{s.complete && <Check size={11} color="#fff" strokeWidth={3} />}</button>
                    <input value={s.text} aria-label="Subtask" onChange={e => set('subtasks', form.subtasks.map(x => x.id === s.id ? { ...x, text: e.target.value } : x))} />
                    <button type="button" className="btn-icon" aria-label={`Remove ${s.text}`} onClick={() => set('subtasks', form.subtasks.filter(x => x.id !== s.id))}><X size={13} /></button>
                  </div>
                ))}
                <div className="flex gap-2">
                  <input id="bi-sub" value={newSub} onChange={e => setNewSub(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addSub() } }} placeholder="Add a subtask" />
                  <button type="button" className="btn btn-sm btn-ghost" onClick={addSub} aria-label="Add subtask"><Plus size={13} /></button>
                </div>
              </Field>
              <Field id="bi-block" label="Can't be finished until">
                {blockedBy.map(id => (
                  <div key={id} className="flex items-center gap-2" style={{ fontSize: 14, color: 'var(--text)' }}>
                    <span style={{ flex: 1 }}>{items.find(i => i.id === id)?.title}</span>
                    <button type="button" className="btn-icon" aria-label="Remove link" onClick={() => setBlockedBy(prev => prev.filter(x => x !== id))}><X size={13} /></button>
                  </div>
                ))}
                <select id="bi-block" value="" onChange={e => e.target.value && setBlockedBy(prev => [...prev, e.target.value])}>
                  <option value="">Pick a task that has to be done first</option>
                  {canBlock.map(i => <option key={i.id} value={i.id}>{i.title}</option>)}
                </select>
              </Field>
              <details className="business-details mb-4" open={showMore}>
                <summary>More: section, start, repeats, effort, labels, link</summary>
                <div className="business-fields" style={{ marginTop: 10 }}>
                  {select(['section', 'section_id'], 'Section', [['', 'No section'], ...sections.filter(s => s.area_id === form.area_id && (!s.project_id || s.project_id === form.project_id || s.id === form.section_id)).map(s => [s.id, s.name]), ['new', '+ New section…']], async e => {
                    if (e.target.value !== 'new') { set('section_id', e.target.value); return }
                    const id = await onNewSection(form.area_id)
                    if (id) set('section_id', id)
                  })}
                  <Field id="bi-start" label="Start"><input id="bi-start" type="date" value={form.start_date} onChange={e => set('start_date', e.target.value)} /></Field>
                  {select(['repeat', 'repeats'], 'Repeats', REPEATS)}
                  {select(['effort', 'effort'], 'Effort', [['', 'Not sized'], ...Object.entries(EFFORT).map(([id, x]) => [id, `${x.label}, ${x.hint}`])])}
                </div>
                <Field id="bi-label" label="Labels, such as Finance or a property">
                  {form.labels.length > 0 && <div className="flex gap-2 wrap">
                    {form.labels.map(l => <button key={l} type="button" className="btn btn-xs btn-ghost" aria-label={`Remove label ${l}`} onClick={() => set('labels', form.labels.filter(x => x !== l))}>{l} <X size={10} /></button>)}
                  </div>}
                  <div className="flex gap-2">
                    <input id="bi-label" list="bi-labels" value={newLabel} onChange={e => setNewLabel(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addLabel() } }} placeholder="Add a label" />
                    <button type="button" className="btn btn-sm btn-ghost" onClick={addLabel} aria-label="Add label"><Plus size={13} /></button>
                  </div>
                  <datalist id="bi-labels">{labels.map(l => <option key={l} value={l} />)}</datalist>
                </Field>
                <Field id="bi-url" label="Link"><div className="flex gap-2"><input id="bi-url" value={form.url} onChange={e => set('url', e.target.value)} placeholder="https://" />{item.url && <a className="btn btn-sm btn-ghost" href={item.url} target="_blank" rel="noreferrer"><ExternalLink size={13} /> Open</a>}</div></Field>
                <div className="flex gap-4 wrap" role="group" aria-label="Also helping" style={{ fontSize: 14 }}>
                  <label className="flex items-center gap-2"><input type="checkbox" checked={form.is_milestone} onChange={e => set('is_milestone', e.target.checked)} /> Milestone</label>
                  {members.length > 1 && members.filter(m => m.user_id !== form.owner_id).map(m => <label key={m.user_id} className="flex items-center gap-2"><input type="checkbox" checked={form.collaborator_ids.includes(m.user_id)} onChange={e => set('collaborator_ids', e.target.checked ? [...form.collaborator_ids, m.user_id] : form.collaborator_ids.filter(x => x !== m.user_id))} /> {m.display_name} is helping</label>)}
                </div>
              </details>
            </>}
          </form>
          {panel && (
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 18 }}>
              <ItemFiles item={item} />
              <ItemComments item={item} members={members} onCommented={onCommented} />
              <ItemActivity item={item} members={members} />
            </div>
          )}
        </div>
        <div className="business-item-foot">
          {error && <p role="alert">{error}</p>}
          {item.id && <button type="button" className="btn btn-ghost btn-sm" onClick={onDelete}><Trash2 size={13} /> Delete</button>}
          <button type="submit" form="bi-form" className="btn btn-business" style={{ marginLeft: 'auto' }} disabled={saving || (!!item.id && !changed)}>{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

function Field({ id, label, children }) {
  return <div className="form-group" style={{ minWidth: 0 }}><label htmlFor={id}>{label}</label>{children}</div>
}
