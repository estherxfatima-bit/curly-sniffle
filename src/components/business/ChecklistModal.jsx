import { useState } from 'react'
import { createPortal } from 'react-dom'
import { X, Plus, Trash2, ArrowUp } from 'lucide-react'
import useLockBodyScroll from '../../hooks/useLockBodyScroll'
import { supabase } from '../../lib/supabase'
import { DAYS } from '../../lib/business'

const blank = () => ({ key: crypto.randomUUID(), title: '', owner_id: '', item_id: '' })
const STARTERS = [
  ['Start of the day', [1, 2, 3, 4, 5], ['Check messages and email replies', "Look at today's bookings", 'Pick my three priorities']],
  ['Monday admin', [1], ['Update money in and out', 'Chase unpaid invoices', 'Plan the week together']],
]

// Make or change a routine: who it's for, when it comes round and its lines.
export default function ChecklistModal({ list, entries, space, userId, members, tasks, onSaved, onClose }) {
  useLockBodyScroll()
  const [form, setForm] = useState({
    name: list.name || '', personal: !!list.user_id, repeat_on: list.repeat_on || 'weekly', weekdays: list.weekdays || [1, 2, 3, 4, 5],
    month_day: list.month_day || 1, on_date: list.on_date || '', paused: !!list.paused,
  })
  const [rows, setRows] = useState(entries.length ? entries.map(e => ({ ...e, key: e.id, owner_id: e.owner_id || '', item_id: e.item_id || '' })) : [blank(), blank()])
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const setRow = (key, patch) => setRows(rs => rs.map(r => (r.key === key ? { ...r, ...patch } : r)))

  async function save(e) {
    e.preventDefault()
    const lines = rows.map(r => ({ ...r, title: r.title.trim() || tasks.find(t => t.id === r.item_id)?.title || '' })).filter(r => r.title)
    if (!form.name.trim()) { setError('Give it a name first.'); return }
    if (!lines.length) { setError('Add at least one line.'); return }
    if (form.repeat_on === 'weekly' && !form.weekdays.length) { setError('Pick at least one day.'); return }
    if (form.repeat_on === 'once' && !form.on_date) { setError('Pick the date.'); return }
    setSaving(true)
    const values = {
      name: form.name.trim(), user_id: form.personal ? userId : null, repeat_on: form.repeat_on, weekdays: form.weekdays.length ? form.weekdays : [1],
      month_day: form.repeat_on === 'monthly' ? Number(form.month_day) : null, on_date: form.repeat_on === 'once' ? form.on_date : null, paused: form.paused,
    }
    const fail = err => { setSaving(false); setError(`Couldn't save: ${err.message}`) }
    const { data: saved, error: err } = await (list.id
      ? supabase.from('business_checklists').update(values).eq('id', list.id)
      : supabase.from('business_checklists').insert({ ...values, space_id: space.id })).select().single()
    if (err) { fail(err); return }
    const gone = entries.filter(x => !lines.some(l => l.id === x.id)).map(x => x.id)
    const results = await Promise.all([
      gone.length && supabase.from('business_checklist_items').delete().in('id', gone),
      ...lines.map((l, i) => {
        const line = { title: l.title, owner_id: form.personal ? null : l.owner_id || null, item_id: l.item_id || null, sort_order: i }
        return l.id ? supabase.from('business_checklist_items').update(line).eq('id', l.id)
          : supabase.from('business_checklist_items').insert({ ...line, space_id: space.id, checklist_id: saved.id })
      }),
    ])
    const failed = results.find(r => r && r.error)
    if (failed) {
      if (!list.id) await supabase.from('business_checklists').delete().eq('id', saved.id) // so trying again doesn't make two
      fail(failed.error); return
    }
    onSaved()
  }
  async function remove() {
    if (!confirm('Delete this checklist and its record of past ticks?')) return
    const { error: err } = await supabase.from('business_checklists').delete().eq('id', list.id)
    if (err) setError(`Couldn't delete: ${err.message}`); else onSaved()
  }

  return createPortal(
    <div className="modal-overlay" onClick={onClose}>
      <form className="modal" role="dialog" aria-label="Checklist" onSubmit={save} onClick={e => e.stopPropagation()} style={{ maxWidth: 600 }}>
        <div className="modal-header"><h2>{list.id ? 'Edit checklist' : 'New checklist'}</h2><button type="button" className="btn-icon" onClick={onClose} aria-label="Close"><X size={16} /></button></div>
        {!list.id && !form.name && (
          <div className="flex gap-2 wrap mb-4"><span style={{ fontSize: 12, alignSelf: 'center' }}>Start from:</span>
            {STARTERS.map(([name, weekdays, lines]) => <button key={name} type="button" className="btn btn-xs btn-ghost" onClick={() => { setForm(f => ({ ...f, name, weekdays, repeat_on: 'weekly' })); setRows(lines.map(title => ({ ...blank(), title }))) }}>{name}</button>)}
          </div>
        )}
        <div className="form-group"><label htmlFor="cl-name">Name</label><input id="cl-name" value={form.name} onChange={e => set('name', e.target.value)} maxLength={80} /></div>
        <div className="business-fields">
          <div className="form-group"><label htmlFor="cl-for">Who it's for</label>
            <select id="cl-for" value={form.personal ? 'me' : 'all'} onChange={e => set('personal', e.target.value === 'me')}><option value="all">Shared with {space.name}</option><option value="me">Just me, private</option></select></div>
          <div className="form-group"><label htmlFor="cl-when">Comes round</label>
            <select id="cl-when" value={form.repeat_on} onChange={e => set('repeat_on', e.target.value)}><option value="weekly">On set days</option><option value="monthly">Once a month</option><option value="once">On one date</option></select></div>
          {form.repeat_on === 'monthly' && <div className="form-group"><label htmlFor="cl-day">Day of the month</label><input id="cl-day" type="number" min="1" max="31" required value={form.month_day} onChange={e => set('month_day', e.target.value)} /></div>}
          {form.repeat_on === 'once' && <div className="form-group"><label htmlFor="cl-date">Date</label><input id="cl-date" type="date" value={form.on_date} onChange={e => set('on_date', e.target.value)} /></div>}
        </div>
        {form.repeat_on === 'weekly' && (
          <div className="flex gap-1 wrap mb-4" role="group" aria-label="Days">
            {DAYS.map((d, i) => { const on = form.weekdays.includes(i + 1); return <button key={d} type="button" className={`btn btn-xs ${on ? 'btn-business' : 'btn-ghost'}`} aria-pressed={on} onClick={() => set('weekdays', on ? form.weekdays.filter(x => x !== i + 1) : [...form.weekdays, i + 1].sort())}>{d}</button> })}
          </div>
        )}
        <h4 className="mb-2">Lines</h4>
        {rows.map((r, i) => (
          <div key={r.key} className="business-line">
            <input value={r.title} onChange={e => setRow(r.key, { title: e.target.value })} placeholder={r.item_id ? 'Uses the task name' : 'What to do'} aria-label={`Line ${i + 1}`} />
            {!form.personal && <select value={r.owner_id} onChange={e => setRow(r.key, { owner_id: e.target.value })} aria-label={`Who does line ${i + 1}`}><option value="">Anyone</option>{members.map(m => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}</select>}
            <select value={r.item_id} onChange={e => setRow(r.key, { item_id: e.target.value })} aria-label={`Linked task for line ${i + 1}`}>
              <option value="">No linked task</option>
              {tasks.filter(t => !t.done || t.id === r.item_id).map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
            </select>
            <span className="flex">
              <button type="button" className="btn-icon" disabled={!i} style={{ opacity: i ? 1 : 0.3 }} aria-label={`Move line ${i + 1} up`} onClick={() => setRows(rs => { const n = [...rs]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; return n })}><ArrowUp size={12} /></button>
              <button type="button" className="btn-icon" aria-label={`Remove line ${i + 1}`} onClick={() => setRows(rs => rs.filter(x => x.key !== r.key))}><X size={12} /></button>
            </span>
          </div>
        ))}
        <button type="button" className="btn btn-xs btn-ghost mb-4" onClick={() => setRows(rs => [...rs, blank()])}><Plus size={11} /> Line</button>
        <p style={{ fontSize: 12, marginBottom: 14 }}>If a line needs a due date, comments or files, link it to a task. Ticking the line then finishes that task.</p>
        {list.id && <label className="flex items-center gap-2 mb-4" style={{ fontSize: 13 }}><input type="checkbox" checked={form.paused} onChange={e => set('paused', e.target.checked)} /> Paused, such as while you're away</label>}
        {error && <p role="alert" style={{ color: 'var(--danger)', fontSize: 13, marginBottom: 12 }}>{error}</p>}
        <div className="flex items-center justify-between">
          {list.id ? <button type="button" className="btn btn-sm btn-ghost" onClick={remove}><Trash2 size={13} /> Delete</button> : <span />}
          <button type="submit" className="btn btn-business" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </form>
    </div>, document.body)
}
