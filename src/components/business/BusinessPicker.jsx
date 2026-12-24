import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { X, Building2, Check } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { useBusinessSpaces } from '../../hooks/useBusinessSpaces'
import useLockBodyScroll from '../../hooks/useLockBodyScroll'
import { areaStyle, byUrgency, familyName, involves } from '../../lib/business'
import { pullBusinessItem, loadPulledIds } from '../../lib/businessPull'
import DueLabel from './DueLabel'

// Pull business tasks into a day (to="today", date=that day) or a week
// (to="week", date=the Monday). Stays open so several can be pulled at once.
export default function BusinessPicker({ to, date, onPulled, onClose }) {
  useLockBodyScroll()
  const { user } = useAuth()
  const { spaces } = useBusinessSpaces()
  const [areas, setAreas] = useState([])
  const [items, setItems] = useState(null)
  const [pulled, setPulled] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    let live = true
    Promise.all([
      supabase.from('business_items').select('*').eq('kind', 'task').eq('done', false),
      loadPulledIds({ to, date, userId: user.id }),
      supabase.from('business_areas').select('id, name, color'),
    ]).then(([res, ids, areasRes]) => {
      if (!live) return
      if (res.error) setError(`Couldn't load tasks: ${res.error.message}`)
      const mine = (res.data || []).filter(i => !i.owner_id || involves(i, user.id))
      setItems(mine.sort(byUrgency))
      setPulled(ids)
      setAreas(areasRes.data || [])
    })
    return () => { live = false }
  }, [to, date, user.id])

  async function pull(item) {
    setPulled(prev => [...prev, item.id])
    const { data, error: err } = await pullBusinessItem(item, { to, date, userId: user.id, spaceName: spaces.find(s => s.id === item.space_id)?.name || 'Business' })
    if (err) {
      setPulled(prev => prev.filter(id => id !== item.id))
      setError(`Couldn't add it: ${err.message}`)
      return
    }
    onPulled(data)
  }

  return createPortal(
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', zIndex: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }} onClick={onClose}>
      <div className="card" role="dialog" aria-label="Pull from business" style={{ width: '100%', maxWidth: 460, maxHeight: '75vh', overflow: 'auto', padding: 18 }} onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="flex items-center gap-2" style={{ fontSize: '0.95rem' }}><Building2 size={14} color="var(--business)" /> Pull from business</h3>
          <button className="btn-icon" onClick={onClose} aria-label="Close"><X size={15} /></button>
        </div>
        <p style={{ fontSize: 12, marginBottom: 10 }}>Yours and shared tasks. Ticking one off here ticks it off on the Business page too.</p>
        {error && <p role="alert" style={{ color: 'var(--danger)', fontSize: 13 }}>{error}</p>}
        {items === null ? <p style={{ fontSize: 13 }}>Loading…</p>
          : items.length === 0 ? <p style={{ fontSize: 13, fontStyle: 'italic', padding: '16px 0' }}>No open business tasks for you.</p>
          : items.map(i => {
            const isIn = pulled.includes(i.id)
            const area = areas.find(a => a.id === i.area_id)
            const space = spaces.find(s => s.id === i.space_id)
            return (
              <button key={i.id} disabled={isIn} onClick={() => pull(i)} style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left', background: 'none', padding: '9px 0 9px 10px', borderLeft: `3px solid ${areaStyle(area).color}`, marginBottom: 6, opacity: isIn ? 0.55 : 1 }}>
                <span style={{ flex: 1 }}>
                  <span style={{ display: 'block', fontSize: 13, color: 'var(--text)' }}>{i.title}</span>
                  <span style={{ fontSize: 11, color: 'var(--text-3)' }}>{spaces.length > 1 && space && `${familyName(space, user.id)} · `}{area?.name} · {!i.owner_id ? 'No owner' : i.owner_id === user.id ? 'You' : 'Helping'} <DueLabel item={i} /></span>
                </span>
                {isIn && <span className="flex items-center gap-1" style={{ fontSize: 11, color: 'var(--success)' }}><Check size={12} /> Added</span>}
              </button>
            )
          })}
      </div>
    </div>,
    document.body,
  )
}
