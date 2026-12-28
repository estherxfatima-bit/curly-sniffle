import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { dishText } from '../../lib/food'
import { foodHome } from '../../lib/foodHome'

// One line on Daily: what's for dinner. It only shows when something's planned.
export default function FoodToday({ userId, date }) {
  const [row, setRow] = useState(null)
  useEffect(() => {
    let live = true
    ;(async () => {
      const home = await foodHome(userId)
      const { data } = await supabase.from('food_plan').select('title, kind, extras').eq('user_id', home).eq('day', date).eq('slot', 'dinner').maybeSingle()
      if (live) setRow(data || null)
    })()
    return () => { live = false }
  }, [userId, date])
  return row ? <p className="fd-today">Dinner: <Link to="/wellness/food">{dishText(row)}</Link></p> : null
}
