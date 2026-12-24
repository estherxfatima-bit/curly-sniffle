import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { SUGGESTED, guessRole, roleOn, rolesOf } from '../../lib/businessRoles'

// Who does which kind of work in this business, and where those tasks go.
export default function Roles({ area, others, sections, members, tasks, onSave, onAddSection, onSort }) {
  const [name, setName] = useState('')
  const [skipped, setSkipped] = useState([])
  const [sorting, setSorting] = useState(false)
  const [busy, setBusy] = useState(false)
  const roles = rolesOf(area)
  const change = (id, patch) => onSave(roles.map(r => (r.id === id ? { ...r, ...patch } : r)), patch.name && { from: roles.find(r => r.id === id).name, to: patch.name })
  const taken = n => roles.some(r => r.name.toLowerCase() === n.toLowerCase())
  const add = n => { if (n && !taken(n)) onSave([...roles, { id: crypto.randomUUID(), name: n, owner_id: null, section_id: null, words: SUGGESTED[n] || '' }]) }
  const left = Object.keys(SUGGESTED).filter(n => !taken(n)), donors = others.filter(a => rolesOf(a).length)
  const nameOf = id => members.find(m => m.user_id === id)?.display_name

  const found = tasks.filter(t => !roleOn(area, t.labels)).map(t => ({ task: t, role: guessRole(area, t.title) })).filter(x => x.role)
  const chosen = found.filter(x => !skipped.includes(x.task.id))
  async function sort() {
    setBusy(true)
    await onSort(chosen)
    setBusy(false)
    setSorting(false)
    setSkipped([])
  }

  return (
    <section className="card" aria-label="Roles">
      <h3>Roles</h3>
      <p style={{ fontSize: 14, margin: '2px 0 14px' }}>Say who does each kind of work. New {area.name} tasks then go to the right person and section by themselves.</p>
      {roles.map(r => (
        <div key={r.id} className="business-role">
          <input key={r.name} defaultValue={r.name} maxLength={40} aria-label={`Name of role ${r.name}`} onBlur={e => { const n = e.target.value.trim(); if (n && n !== r.name && !roles.some(x => x.id !== r.id && x.name.toLowerCase() === n.toLowerCase())) change(r.id, { name: n }); else e.target.value = r.name }} />
          <select value={r.owner_id || ''} aria-label={`Who does ${r.name}`} onChange={e => change(r.id, { owner_id: e.target.value || null })}><option value="">Nobody yet</option>{members.map(m => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}</select>
          <select value={r.section_id || ''} aria-label={`Section for ${r.name}`} onChange={async e => { const id = e.target.value === 'new' ? await onAddSection(area.id, r.name) : e.target.value; if (e.target.value !== 'new' || id) change(r.id, { section_id: id || null }) }}>
            <option value="">Any section</option>{sections.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}{!sections.some(s => s.name === r.name) && <option value="new">+ New section, {r.name}</option>}
          </select>
          <button className="btn-icon" aria-label={`Delete role ${r.name}`} onClick={() => confirm(`Delete the ${r.name} role? Its tasks stay as they are.`) && onSave(roles.filter(x => x.id !== r.id))}><Trash2 size={14} /></button>
          <label>Spot it by these words<input key={r.words} defaultValue={r.words} aria-label={`Words for ${r.name}`} placeholder="instagram, tiktok, post" onBlur={e => e.target.value.trim() !== (r.words || '') && change(r.id, { words: e.target.value.trim() })} /></label>
        </div>
      ))}
      <form className="flex gap-2" onSubmit={e => { e.preventDefault(); add(name.trim()); setName('') }}>
        <input value={name} maxLength={40} onChange={e => setName(e.target.value)} placeholder="New role" aria-label="New role" /><button className="btn btn-sm btn-ghost" disabled={!name.trim()}><Plus size={13} /> Add</button>
      </form>
      {left.length > 0 && <div className="flex items-center gap-1 wrap" role="group" aria-label="Common roles" style={{ marginTop: 10 }}>{left.map(n => <button key={n} className="business-chip" onClick={() => add(n)}>+ {n}</button>)}</div>}
      {roles.length === 0 && donors.length > 0 && <div className="flex items-center gap-1 wrap" style={{ marginTop: 10 }}>{donors.map(a => <button key={a.id} className="btn btn-sm btn-ghost" onClick={() => onSave(rolesOf(a).map(r => ({ ...r, id: crypto.randomUUID(), section_id: null })))}>Copy from {a.name}</button>)}</div>}

      {found.length > 0 && !sorting && <p className="business-role-sort">{found.length} open {found.length === 1 ? 'task looks' : 'tasks look'} like one of these. <button className="btn btn-sm btn-business" onClick={() => setSorting(true)}>See and sort them</button></p>}
      {sorting && (
        <div className="business-role-sort" role="group" aria-label="Sort tasks by role">
          <p>Untick any that are wrong. Tasks that already have someone keep them.</p>
          {found.map(({ task, role }) => (
            <label key={task.id}><input type="checkbox" checked={!skipped.includes(task.id)} onChange={() => setSkipped(s => (s.includes(task.id) ? s.filter(x => x !== task.id) : [...s, task.id]))} />
              <span>{task.title}<small>{role.name}, {nameOf(task.owner_id || role.owner_id) || 'no owner'}</small></span></label>
          ))}
          <div className="flex gap-2" style={{ marginTop: 10 }}><button className="btn btn-sm btn-business" disabled={busy || !chosen.length} onClick={sort}>{busy ? 'Sorting…' : `Sort ${chosen.length}`}</button><button className="btn btn-sm btn-ghost" onClick={() => setSorting(false)}>Cancel</button></div>
        </div>
      )}
    </section>
  )
}
