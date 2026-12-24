import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Building2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useBusinessSpaces } from '../../hooks/useBusinessSpaces'
import { areaStyle, isPressing, sortTasks } from '../../lib/business'
import DueLabel from './DueLabel'

const SHOWN = 4

// Dashboard card: just what's pressing, with a way in to the full page.
export default function BusinessCard() {
  const { spaces } = useBusinessSpaces()
  const isMember = spaces.length > 0
  const [areas, setAreas] = useState([])
  const [items, setItems] = useState(null)

  useEffect(() => {
    if (!isMember) return
    let live = true
    Promise.all([
      supabase.from('business_items').select('*').eq('kind', 'task').eq('done', false),
      supabase.from('business_areas').select('id, name, color'),
    ]).then(([i, a]) => { if (live) { setItems(i.data || []); setAreas(a.data || []) } })
    return () => { live = false }
  }, [isMember])

  if (!isMember) return null
  const pressing = (items || []).filter(i => isPressing(i)).sort(sortTasks)
  const members = spaces.flatMap(s => s.members)
  const nameOf = id => members.find(m => m.user_id === id)?.display_name || 'Everyone'
  const areaOf = i => areas.find(a => a.id === i.area_id)

  return (
    <div className="card card-business">
      <div className="flex items-center justify-between mb-3">
        <h3 className="flex items-center gap-2"><Building2 size={14} color="var(--business)" /> Business</h3>
        <Link to="/business" style={{ fontSize: 12, color: 'var(--business)', textDecoration: 'none' }}>Open →</Link>
      </div>
      {items === null ? (
        <p style={{ fontSize: 13, color: 'var(--text-3)' }}>Loading…</p>
      ) : pressing.length === 0 ? (
        <p style={{ fontSize: 13, color: 'var(--text-3)', fontStyle: 'italic' }}>Nothing pressing right now.</p>
      ) : (
        <>
          {pressing.slice(0, SHOWN).map(i => (
            <div key={i.id} style={{ borderLeft: `3px solid ${areaStyle(areaOf(i)).color}`, paddingLeft: 10, marginBottom: 10 }}>
              <p style={{ fontSize: 13, color: 'var(--text)', lineHeight: 1.4 }}>{i.title}</p>
              <p style={{ fontSize: 11, color: 'var(--text-3)' }}>
                {areaOf(i)?.name} · {nameOf(i.owner_id)} <DueLabel item={i} />
              </p>
            </div>
          ))}
          {pressing.length > SHOWN && (
            <p style={{ fontSize: 12, color: 'var(--text-3)' }}>and {pressing.length - SHOWN} more</p>
          )}
        </>
      )}
    </div>
  )
}
