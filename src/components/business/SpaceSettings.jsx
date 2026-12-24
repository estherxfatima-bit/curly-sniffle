import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Plus } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { COLORS, areaStyle, paths } from '../../lib/business'
import Glossary from './Glossary'

export default function SpaceSettings({ space, areas, onChanged, onNewSpace, onImport }) {
  const { user } = useAuth()
  const me = space.members.find(m => m.user_id === user.id)
  const isOwner = space.members.find(m => m.user_id === user.id)?.role === 'owner'
  const [partners, setPartners] = useState([])
  const [newArea, setNewArea] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    async function load() {
      const { data: rows } = await supabase.from('accountability_partners').select('partner_id').eq('user_id', user.id).eq('status', 'accepted')
      const ids = (rows || []).map(r => r.partner_id)
      if (!ids.length) return
      const { data } = await supabase.from('profiles').select('id, email, display_name').in('id', ids)
      if (live) setPartners(data || [])
    }
    load()
    return () => { live = false }
  }, [user.id])

  async function run(query) {
    const { error: err } = await query
    setError(err ? `That didn't work: ${err.message}` : '')
    if (!err) await onChanged()
    return !err
  }
  const canAdd = partners.filter(p => !space.members.some(m => m.user_id === p.id))
  const nameOf = p => p.display_name || p.email?.split('@')[0] || 'Partner'

  const update = patch => run(supabase.from('business_members').update(patch).eq('space_id', space.id).eq('user_id', user.id))
  const toggle = ([k, label, hint]) => (
    <label key={k} className="business-toggle"><input type="checkbox" checked={!!me?.[k]} onChange={e => update({ [k]: e.target.checked })} /><span>{label}{hint && <small>{hint}</small>}</span></label>
  )

  return (
    <div className="business-settings">
      {error && <p role="alert" style={{ color: 'var(--danger)', fontSize: 14 }}>{error}</p>}
      <section className="card" aria-label="Businesses">
        <h3>Businesses in {space.name}</h3>
        <p style={{ fontSize: 13, margin: '2px 0 8px' }}>Each one has its own name, picture, colour and sections.</p>
        {areas.map(a => <Link key={a.id} to={paths.area(a.id, 'settings')} className="business-row"><i className="business-dot" style={{ background: areaStyle(a).color }} /><span>{a.name}</span><ChevronRight size={15} /></Link>)}
        <form className="flex gap-2" style={{ marginTop: 12 }} onSubmit={async e => {
          e.preventDefault()
          const name = newArea.trim()
          if (name && await run(supabase.from('business_areas').insert({ space_id: space.id, name, color: Object.keys(COLORS)[areas.length % 5], sort_order: areas.length }))) setNewArea('')
        }}>
          <input value={newArea} onChange={e => setNewArea(e.target.value)} placeholder="New business" aria-label="New business" />
          <button type="submit" className="btn btn-ghost btn-sm" disabled={!newArea.trim()}><Plus size={13} /> Add</button>
        </form>
      </section>

      <section className="card" aria-label="People">
        <h3>People</h3>
        {space.members.map(m => (
          <div key={m.user_id} className="flex items-center gap-2" style={{ fontSize: 14, padding: '7px 0', color: 'var(--text)' }}>
            <span style={{ flex: 1 }}>{m.display_name}{m.role === 'owner' && <small style={{ color: 'var(--text-3)' }}>, owner</small>}</span>
            {m.role === 'member' && (isOwner || m.user_id === user.id) && (
              <button className="btn btn-xs btn-ghost" onClick={() => confirm(m.user_id === user.id ? `Leave ${space.name}?` : `Remove ${m.display_name}? They'll lose access straight away.`) && run(supabase.from('business_members').delete().eq('space_id', space.id).eq('user_id', m.user_id))}>
                {m.user_id === user.id ? 'Leave' : 'Remove'}
              </button>
            )}
          </div>
        ))}
        {isOwner && (canAdd.length > 0 ? (
          <select value="" aria-label="Add a partner" style={{ marginTop: 6 }} onChange={e => {
            const p = canAdd.find(x => x.id === e.target.value)
            if (p && confirm(`Add ${nameOf(p)}? They'll see everything in ${space.name}, including the money.`)) run(supabase.rpc('add_business_member', { p_space: space.id, p_user: p.id, p_display_name: nameOf(p) }))
          }}>
            <option value="">Add one of your partners…</option>
            {canAdd.map(p => <option key={p.id} value={p.id}>{nameOf(p)}</option>)}
          </select>
        ) : <p style={{ fontSize: 13 }}>To add someone, connect with them on the Partners page first.</p>)}
        <p style={{ fontSize: 13, marginTop: 10 }}>Everyone here can see and change every business in {space.name}, including the money. Removing someone ends their access straight away and takes its open tasks out of their day and week.</p>
      </section>

      <section className="card" aria-label="My alerts">
        <h3 style={{ marginBottom: 6 }}>My alerts</h3>
        {[['notify_assigned', "When I'm given a task"], ['notify_comments', 'When someone comments'], ['morning_alert', 'Each morning, what needs me', 'At about 8am, with a short look back on Mondays. Nothing due, no alert.'], ['auto_pull', 'Put my due and late tasks in my day', 'The first time you open your to-dos each day.']].map(toggle)}
      </section>

      {isOwner && (
        <section className="card" aria-label="Company">
          <h3>{space.name}</h3>
          <label className="business-field" htmlFor="ss-name">Company name</label>
          <input id="ss-name" key={space.name} defaultValue={space.name} maxLength={60} onBlur={e => { const name = e.target.value.trim(); if (name && name !== space.name) run(supabase.from('business_spaces').update({ name }).eq('id', space.id)); else e.target.value = space.name }} />
          <p className="business-field">Weekly review</p>
          {[['stale_days', 'Raise a task after this many quiet days', 90], ['stale_area_days', 'Raise a project or business after', 180]].map(([k, label, max]) => (
            <label key={k} className="flex items-center gap-2" style={{ fontSize: 14, padding: '3px 0' }}><span style={{ flex: 1 }}>{label}</span><input type="number" min="1" max={max} defaultValue={space[k]} style={{ width: 80 }} onBlur={e => { const v = Number(e.target.value); if (v >= 1 && v <= max && v !== space[k]) run(supabase.from('business_spaces').update({ [k]: v }).eq('id', space.id)) }} /></label>
          ))}
        </section>
      )}

      <div><Glossary /></div>
      <div className="flex gap-2 wrap">
        <button className="btn btn-ghost btn-sm" onClick={onImport}>Import from Asana</button>
        <button className="btn btn-ghost btn-sm" onClick={onNewSpace}><Plus size={13} /> Start a separate company</button>
      </div>
    </div>
  )
}
