import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X, Plus } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import useLockBodyScroll from '../../hooks/useLockBodyScroll'
import { COLORS } from '../../lib/business'
import Glossary from './Glossary'

export default function SpaceSettings({ space, areas, onChanged, onNewSpace, onImport, onClose }) {
  useLockBodyScroll()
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

  return createPortal(
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" role="dialog" aria-label="Space settings" onClick={e => e.stopPropagation()}>
        <div className="modal-header"><h2>{space.name}</h2><button className="btn-icon" onClick={onClose} aria-label="Close"><X size={16} /></button></div>

        <h4 className="mb-2">People</h4>
        {space.members.map(m => (
          <div key={m.user_id} className="flex items-center gap-2" style={{ fontSize: 13, padding: '5px 0', color: 'var(--text)' }}>
            <span style={{ flex: 1 }}>{m.display_name}{m.role === 'owner' && <span style={{ color: 'var(--text-3)', fontSize: 11 }}> · owner</span>}</span>
            {m.role === 'member' && (isOwner || m.user_id === user.id) && (
              <button className="btn btn-xs btn-ghost" onClick={() => confirm(m.user_id === user.id ? `Leave ${space.name}?` : `Remove ${m.display_name}? They'll lose access straight away.`) && run(supabase.from('business_members').delete().eq('space_id', space.id).eq('user_id', m.user_id))}>
                {m.user_id === user.id ? 'Leave' : 'Remove'}
              </button>
            )}
          </div>
        ))}
        {isOwner && (canAdd.length > 0 ? (
          <select value="" aria-label="Add a partner" style={{ fontSize: 13, marginTop: 6 }} onChange={e => {
            const p = canAdd.find(x => x.id === e.target.value)
            if (p && confirm(`Add ${nameOf(p)}? They'll see everything in ${space.name}, including the money.`)) run(supabase.rpc('add_business_member', { p_space: space.id, p_user: p.id, p_display_name: nameOf(p) }))
          }}>
            <option value="">Add one of your partners…</option>
            {canAdd.map(p => <option key={p.id} value={p.id}>{nameOf(p)}</option>)}
          </select>
        ) : <p style={{ fontSize: 12 }}>To add someone, connect with them on the Partners page first.</p>)}

        <p style={{ fontSize: 12, marginTop: 8 }}>Everyone here can see and change everything in {space.name}: tasks, money, files and comments. Owners can also rename it and add or remove people. Removing someone ends their access straight away and takes its open tasks out of their day and week.</p>

        <h4 className="mb-2" style={{ marginTop: 24 }}>My alerts</h4>
        {[['notify_assigned', "When I'm given a task"], ['notify_comments', 'When someone comments']].map(([k, label]) => (
          <label key={k} className="flex items-center gap-2" style={{ fontSize: 13, padding: '3px 0' }}><input type="checkbox" checked={!!me?.[k]} onChange={e => run(supabase.from('business_members').update({ [k]: e.target.checked }).eq('space_id', space.id).eq('user_id', user.id))} /> {label}</label>
        ))}

        <h4 className="mb-2" style={{ marginTop: 24 }}>Do this for me</h4>
        {[['auto_pull', 'Put my due and late tasks in my day', 'Happens the first time you open your to-dos each day.'], ['morning_alert', 'Tell me each morning what needs me', 'An alert at about 8am, with a short look back on Mondays. Nothing due, no alert.']].map(([k, label, hint]) => (
          <label key={k} className="flex items-center gap-2" style={{ fontSize: 13, padding: '3px 0', alignItems: 'flex-start' }}><input type="checkbox" checked={!!me?.[k]} style={{ marginTop: 3 }} onChange={e => run(supabase.from('business_members').update({ [k]: e.target.checked }).eq('space_id', space.id).eq('user_id', user.id))} /> <span>{label}<span style={{ display: 'block', fontSize: 12, color: 'var(--text-3)' }}>{hint}</span></span></label>
        ))}

        {isOwner && <>
          <h4 className="mb-2" style={{ marginTop: 24 }}>Weekly review</h4>
          {[['stale_days', 'Raise a task after this many days with nothing new', 90], ['stale_area_days', 'Raise a project or area after', 180]].map(([k, label, max]) => (
            <label key={k} className="flex items-center gap-2" style={{ fontSize: 13, padding: '3px 0' }}><span style={{ flex: 1 }}>{label}</span><input type="number" min="1" max={max} defaultValue={space[k]} style={{ width: 76 }} onBlur={e => { const v = Number(e.target.value); if (v >= 1 && v <= max && v !== space[k]) run(supabase.from('business_spaces').update({ [k]: v }).eq('id', space.id)) }} /></label>
          ))}
        </>}

        <h4 className="mb-2" style={{ marginTop: 24 }}>Areas</h4>
        {areas.map(a => (
          <div key={a.id} className="flex items-center gap-2" style={{ marginBottom: 6 }}>
            <input defaultValue={a.name} aria-label="Area name" onBlur={e => { const name = e.target.value.trim(); if (name && name !== a.name) run(supabase.from('business_areas').update({ name }).eq('id', a.id)) }} />
            <select value={a.color} aria-label={`${a.name} colour`} style={{ width: 100, flexShrink: 0 }} onChange={e => run(supabase.from('business_areas').update({ color: e.target.value }).eq('id', a.id))}>
              {Object.entries(COLORS).map(([id, c]) => <option key={id} value={id}>{c.label}</option>)}
            </select>
          </div>
        ))}
        <form className="flex gap-2" onSubmit={async e => {
          e.preventDefault()
          const name = newArea.trim()
          if (name && await run(supabase.from('business_areas').insert({ space_id: space.id, name, color: Object.keys(COLORS)[areas.length % 5], sort_order: areas.length }))) setNewArea('')
        }}>
          <input value={newArea} onChange={e => setNewArea(e.target.value)} placeholder="New area" aria-label="New area" />
          <button type="submit" className="btn btn-ghost btn-sm" aria-label="Add area"><Plus size={12} /></button>
        </form>
        {error && <p role="alert" style={{ color: 'var(--danger)', fontSize: 13, marginTop: 10 }}>{error}</p>}
        <div style={{ marginTop: 20 }}><Glossary /></div>
        <div className="flex gap-2 wrap" style={{ marginTop: 20 }}>
        <button className="btn btn-ghost btn-sm" onClick={onImport}>Import from Asana</button>
        <button className="btn btn-ghost btn-sm" onClick={onNewSpace}><Plus size={12} /> Start another business space</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
