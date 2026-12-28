import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'

// One line on Daily: what's for dinner. It only shows when something's planned.
export default function FoodToday({ userId, date }) {
  const [row, setRow] = useState(null)
  useEffect(() => {
    let live = true
    ;(async () => {
      const { data: mine } = await supabase.from('food_members').select('group_id').eq('user_id', userId).eq('joined', true).maybeSingle()
      const { data: group } = mine ? await supabase.from('food_groups').select('created_by, together').eq('id', mine.group_id).maybeSingle() : {}
      const home = group?.together ? group.created_by : userId
      const { data } = await supabase.from('food_plan').select('title, kind').eq('user_id', home).eq('day', date).eq('slot', 'dinner').maybeSingle()
      if (live) setRow(data || null)
    })()
    return () => { live = false }
  }, [userId, date])
  return row ? <p className="fd-today">Dinner: <Link to="/food">{row.kind === 'leftovers' ? `leftover ${row.title}` : row.title}</Link></p> : null
}
