import { useEffect, useState } from 'react'
import { SLOTS, cap } from '../../lib/food'
import { foodHome } from '../../lib/foodHome'
import { supabase } from '../../lib/supabase'

export default function FoodCard({ userId, today, onOpen }) {
  const [rows, setRows] = useState(null)
  useEffect(() => { let live = true; foodHome(userId).then(home => supabase.from('food_plan').select('slot, title, kind').eq('user_id', home).eq('day', today)).then(({ data }) => { if (live) setRows(data || []) }); return () => { live = false } }, [userId, today])
  const at = s => rows?.find(r => r.slot === s), list = SLOTS.filter(at)
  return (
    <article className="mo-card we-three"><button type="button" onClick={onOpen}><h2>Food today</h2><span>Open</span></button>
      {list.map(s => <div className="mo-row" key={s}><p><small>{cap(s)}</small>{at(s).kind === 'leftovers' ? 'Leftover ' : ''}{at(s).title}</p></div>)}
      {rows && !list.length && <><p className="wk-quiet">Nothing planned today.</p><button type="button" className="btn btn-career" onClick={onOpen}>Plan my week</button></>}
    </article>
  )
}
