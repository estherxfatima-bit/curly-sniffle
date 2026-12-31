import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { addDays, format, startOfWeek } from 'date-fns'
import { Check } from 'lucide-react'
import '../../weekly.css'
import '../../finance.css'
import '../../food.css'
import '../../reset.css'
import { supabase } from '../../lib/supabase'
import { foodHome } from '../../lib/foodHome'
import { useSave } from '../../hooks/useSave'
import { useStored } from '../../hooks/useStored'
import { Side } from '../money/bits'

const iso = d => format(d, 'yyyy-MM-dd')

// From Sunday morning to Monday night, until it's done: four quick things that
// make the week easier. children: what shows the rest of the time.
export default function SundayReset({ userId, children }) {
  const now = new Date(), sunday = now.getDay() === 0, on = sunday || now.getDay() === 1, week = iso(startOfWeek(addDays(now, sunday ? 1 : 0), { weekStartsOn: 1 }))
  const kept = useStored(userId, 'reset'), held = kept.value?.[0], state = held?.week === week ? held : { week, done: [] }, { busy, note, run } = useSave(), [open, setOpen] = useState(false), [meals, setMeals] = useState(null)
  const due = on && kept.value && !state.over
  useEffect(() => {
    if (!due) return
    let live = true
    foodHome(userId).then(home => supabase.from('food_plan').select('id', { count: 'exact', head: true }).eq('user_id', home).eq('kind', 'meal').gte('day', week).lte('day', iso(addDays(new Date(`${week}T12:00:00`), 6)))).then(({ count }) => { if (live) setMeals(count ?? null) }).catch(() => {})
    return () => { live = false }
  }, [due, userId, week])
  if (!due && !open) return children
  const steps = [
    ['meals', 'Meals', meals ? `${meals} planned so far` : 'Pick a few things to cook', 'Plan the week', `/wellness/food?week=${week}`],
    ['money', 'Money', 'See what’s left and what’s going out', 'Check Finance', '/finance'],
    ['beauty', 'Beauty', 'See what’s due, like hair, nails or a wax', 'Check routines', '/wellness?tab=routines'],
    ['habits', 'Habits', 'Keep them, rest one or bring one back', 'Look at habits', '/habits'],
  ]
  const put = patch => run(() => kept.save([{ ...state, ...patch }])), n = state.done.length
  const flip = id => { const done = state.done.includes(id) ? state.done.filter(x => x !== id) : [...state.done, id]; put({ done }) }
  const finish = async () => { if (await put({ over: true })) setOpen(false) }
  return (
    <div className="wk mo rs">
      <div className="rs-card"><div><h2>{sunday ? 'Sunday reset' : 'Set up your week'}</h2><p>{n ? `${n} of 4 done. Pick up where you left off.` : 'Meals, money, beauty and habits. Ten minutes, and skip what you like.'}</p></div>
        <span>{sunday && <Link className="wk-link" to="/weekly?review=1">Look back on the week</Link>}<button type="button" className="btn btn-career" onClick={() => setOpen(true)}>{n ? 'Carry on' : 'Start'}</button></span></div>
      {open && <Side title={sunday ? 'Sunday reset' : 'Set up your week'} onClose={() => setOpen(false)}>
        <div className="fd-fill">
          <p className="wk-quiet">Do any of these, in any order. Tick one when you’re happy with it.</p>
          {note}
          <ol className="rs-steps">{steps.map(([id, name, says, go, to]) => { const done = state.done.includes(id); return (
            <li key={id} className={done ? 'done' : ''}><button type="button" className="rs-tick" aria-pressed={done} aria-label={`${name} sorted`} disabled={busy} onClick={() => flip(id)}>{done && <Check size={18} strokeWidth={3} />}</button><div><b>{name}</b><small>{says}</small></div><Link className="wk-link" to={to}>{go}</Link></li>) })}</ol>
          <footer><button type="button" className="btn btn-career" disabled={busy} onClick={finish}>{n === 4 ? 'All set for the week' : n ? 'That’ll do for this week' : 'Skip it this week'}</button></footer>
        </div>
      </Side>}
    </div>
  )
}
