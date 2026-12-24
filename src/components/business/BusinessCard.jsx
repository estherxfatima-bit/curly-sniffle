import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { format, addDays, parseISO } from 'date-fns'
import { Building2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useBusinessSpaces } from '../../hooks/useBusinessSpaces'
import { areaStyle, dueState, isPressing, byUrgency, paths } from '../../lib/business'
import DueLabel from './DueLabel'
import Health from './Health'

const SHOWN = 5
const TITLES = { pressing: 'Business: pressing', week: 'Business: next 7 days', each: 'Your businesses' }

// Dashboard widgets for the business side. Every line opens the thing itself.
export default function BusinessCard({ show = 'pressing' }) {
  const { spaces } = useBusinessSpaces()
  const isMember = spaces.length > 0
  const [areas, setAreas] = useState([])
  const [items, setItems] = useState(null)

  useEffect(() => {
    if (!isMember) return
    let live = true
    Promise.all([
      supabase.from('business_items').select('*').eq('kind', 'task').eq('done', false),
      supabase.from('business_areas').select('id, name, color, health').order('sort_order'),
    ]).then(([i, a]) => { if (live) { setItems(i.data || []); setAreas(a.data || []) } })
    return () => { live = false }
  }, [isMember])

  if (!isMember) return null
  const today = format(new Date(), 'yyyy-MM-dd'), until = format(addDays(new Date(), 7), 'yyyy-MM-dd')
  const list = (items || []).filter(i => (show === 'week' ? i.due_date >= today && i.due_date <= until : isPressing(i))).sort(show === 'week' ? (a, b) => (a.due_date < b.due_date ? -1 : 1) : byUrgency)
  const members = spaces.flatMap(s => s.members)
  const nameOf = id => members.find(m => m.user_id === id)?.display_name || 'No owner'
  const areaOf = i => areas.find(a => a.id === i.area_id)

  return (
    <div className="card card-business">
      <div className="flex items-center justify-between mb-2">
        <h3 className="flex items-center gap-2"><Building2 size={14} color="var(--business)" /> {TITLES[show]}</h3>
        <Link to="/business" className="business-more">Open</Link>
      </div>
      {items === null ? <p style={{ fontSize: 13 }}>Loading…</p>
        : show === 'each' ? areas.map(a => {
          const open = items.filter(i => i.area_id === a.id), late = open.filter(t => dueState(t) === 'overdue').length
          return <Link key={a.id} to={paths.area(a.id)} className="business-row"><i className="business-dot" style={{ background: areaStyle(a).color }} /><span>{a.name}<small>{open.length} to do{late > 0 && `, ${late} overdue`}</small></span><Health value={a.health} /></Link>
        })
        : list.length === 0 ? <p style={{ fontSize: 13 }}>{show === 'week' ? 'Nothing due in the next 7 days.' : 'Nothing pressing right now.'}</p>
        : <>
          {list.slice(0, SHOWN).map(i => (
            <Link key={i.id} to={paths.task(i)} className="business-row"><i className="business-dot" style={{ background: areaStyle(areaOf(i)).color }} /><span>{i.title}<small>{areaOf(i)?.name}, {nameOf(i.owner_id)}</small></span><small>{show === 'week' ? format(parseISO(i.due_date), 'EEE d MMM') : <DueLabel item={i} plain />}</small></Link>
          ))}
          {list.length > SHOWN && <p style={{ fontSize: 12, marginTop: 8 }}>and {list.length - SHOWN} more</p>}
        </>}
    </div>
  )
}
