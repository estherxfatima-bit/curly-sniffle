import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { COLORS, PICTURES, areaStyle, hasPhase83, pictureOf } from '../../lib/business'
import Scene from './Scene'

// Settings for one business only. People and alerts belong to the company.
export default function AreaSettings({ space, area, areas, data, sections, onSaveArea, onSections, onReload, onError }) {
  const navigate = useNavigate()
  const [name, setName] = useState(area.name)
  const [newSection, setNewSection] = useState('')
  const { color } = areaStyle(area)
  const used = [['items', 'task, note or link', 'tasks, notes and links'], ['projects', 'project', 'projects'], ['months', 'month of figures', 'months of figures']]
    .map(([k, one, many]) => [data[k].filter(x => x.area_id === area.id).length, one, many]).filter(([n]) => n)
  const at = areas.findIndex(a => a.id === area.id)

  async function move(dir) {
    const list = [...areas]
    list.splice(at + dir, 0, list.splice(at, 1)[0])
    const results = await Promise.all(list.map((a, i) => (a.sort_order === i ? null : supabase.from('business_areas').update({ sort_order: i }).eq('id', a.id))))
    const failed = results.find(r => r?.error)
    if (failed) onError(`Couldn't move it: ${failed.error.message}`)
    onReload()
  }
  async function remove() {
    if (!confirm(`Delete ${area.name}? This can't be undone.`)) return
    const { error } = await supabase.from('business_areas').delete().eq('id', area.id)
    if (error) { onError(`Couldn't delete it: ${error.message}`); return }
    navigate('/business')
    onReload()
  }

  return (
    <div className="business-settings">
      <section className="card" aria-label="Name and look">
        <h3>Name and look</h3>
        <label className="business-field" htmlFor="as-name">Name</label>
        <input id="as-name" value={name} maxLength={60} onChange={e => setName(e.target.value)} onBlur={() => { const next = name.trim(); if (!next) setName(area.name); else if (next !== area.name) onSaveArea(area.id, { name: next }) }} />
        {hasPhase83(areas) && <><p className="business-field">Picture</p>
        <div className="business-pictures" role="group" aria-label="Picture">
          {Object.entries(PICTURES).map(([id, label]) => <button key={id} aria-pressed={pictureOf(area) === id} onClick={() => onSaveArea(area.id, { picture: id })} style={{ '--c': color }}><Scene name={id} color={color} />{label}</button>)}
        </div></>}
        <p className="business-field">Colour</p>
        <div className="business-swatches" role="group" aria-label="Colour">
          {Object.entries(COLORS).map(([id, c]) => <button key={id} aria-pressed={area.color === id} onClick={() => onSaveArea(area.id, { color: id })}><i style={{ background: c.swatch }} />{c.label}</button>)}
        </div>
        <p className="business-field">Place on the {space.name} page</p>
        <div className="flex items-center gap-2 wrap">
          <button className="btn btn-sm btn-ghost" disabled={at === 0} onClick={() => move(-1)}><ArrowUp size={13} /> Earlier</button>
          <button className="btn btn-sm btn-ghost" disabled={at === areas.length - 1} onClick={() => move(1)}><ArrowDown size={13} /> Later</button>
          <span style={{ fontSize: 13 }}>{at === 0 ? 'First, so it gets the biggest picture.' : `Number ${at + 1} of ${areas.length}.`}</span>
        </div>
      </section>

      <section className="card" aria-label="Task sections">
        <h3>Task sections</h3>
        <p style={{ fontSize: 13, margin: '2px 0 12px' }}>The headings your {area.name} tasks sit under.</p>
        {sections.map((s, i) => (
          <div key={s.id} className="flex items-center gap-1" style={{ marginBottom: 6 }}>
            <input key={s.name} defaultValue={s.name} aria-label={`Section ${s.name}`} onBlur={e => { const next = e.target.value.trim(); if (next && next !== s.name) onSections.rename(s, next); else e.target.value = s.name }} />
            <button className="btn-icon" disabled={i === 0} aria-label={`Move ${s.name} up`} onClick={() => onSections.move(s, -1)}><ArrowUp size={14} /></button>
            <button className="btn-icon" disabled={i === sections.length - 1} aria-label={`Move ${s.name} down`} onClick={() => onSections.move(s, 1)}><ArrowDown size={14} /></button>
            <button className="btn-icon" aria-label={`Delete section ${s.name}`} onClick={() => onSections.remove(s)}><Trash2 size={14} /></button>
          </div>
        ))}
        <form className="flex gap-2" style={{ marginTop: 10 }} onSubmit={async e => { e.preventDefault(); if (newSection.trim() && await onSections.add(area.id, newSection.trim())) setNewSection('') }}>
          <input value={newSection} onChange={e => setNewSection(e.target.value)} placeholder="New section" aria-label="New section" /><button className="btn btn-sm btn-ghost" disabled={!newSection.trim()}><Plus size={13} /> Add</button>
        </form>
      </section>

      <section className="card" aria-label="Money chart">
        <h3>Money chart</h3>
        <label className="business-field" htmlFor="as-title">Title</label>
        <input id="as-title" key={area.money_title} defaultValue={area.money_title || ''} placeholder={`${area.name}: money in and out`} onBlur={e => { const v = e.target.value.trim() || null; if (v !== (area.money_title || null)) onSaveArea(area.id, { money_title: v }) }} />
        <label className="flex items-center gap-2" style={{ fontSize: 14, marginTop: 14 }}><input type="checkbox" checked={area.money_on_overview} onChange={e => onSaveArea(area.id, { money_on_overview: e.target.checked })} /> Include it in the {space.name} money widget</label>
      </section>

      <section className="card" aria-label={`Delete ${area.name}`}>
        <h3>Delete {area.name}</h3>
        {used.length
          ? <p style={{ fontSize: 14, marginTop: 6 }}>It still has {used.map(([n, one, many]) => `${n} ${n === 1 ? one : many}`).join(', ')}. Move or delete those first, so nothing gets lost by accident.</p>
          : <button className="btn btn-sm btn-danger" style={{ marginTop: 10 }} onClick={remove}><Trash2 size={13} /> Delete {area.name}</button>}
      </section>
      <p style={{ fontSize: 13 }}>Looking for people, alerts or the weekly review? Those cover everything, so they're in <Link to="/business/settings" style={{ color: 'var(--business)', fontWeight: 600 }}>{space.name} settings</Link>.</p>
    </div>
  )
}
