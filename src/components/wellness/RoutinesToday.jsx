import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { inOrder, iso } from '../../lib/wellness'

// Routines that are due, on Daily. Ones that have slipped for weeks get one line, not a list.
export default function RoutinesToday({ userId, date }) {
  const [list, setList] = useState([]), [done, setDone] = useState(null), [problem, setProblem] = useState(''), today = iso(new Date())
  useEffect(() => { let live = true; supabase.from('wellness_routines').select('*').eq('user_id', userId).then(({ data }) => { if (live) setList(data || []) }); return () => { live = false } }, [userId])
  if (date !== today) return null
  const save = async (r, last_done_date, was) => {
    const { data, error } = await supabase.from('wellness_routines').update({ last_done_date }).eq('id', r.id).select()
    if (error || !data?.length) { setProblem("That didn't save. Try again."); return }
    setProblem(''); setList(l => l.map(x => (x.id === r.id ? data[0] : x))); setDone(was === undefined ? null : { r, was })
  }
  const all = inOrder(list), due = all.filter(x => x.s.state === 'due').slice(0, 3), ask = all.filter(x => x.s.state === 'ask' && x.r.last_done_date).length
  if (!due.length && !ask && !done) return null
  return (
    <div className="we-today">
      {due.map(({ r, s }) => <p key={r.id}><Link to="/wellness?tab=routines"><b>{r.name}</b></Link><span>{s.says}</span><button type="button" onClick={() => save(r, today, r.last_done_date)}>Done</button></p>)}
      {done && <p role="status"><span>{done.r.name} done.</span><button type="button" onClick={() => save(done.r, done.was)}>Undo</button></p>}
      {ask > 0 && <p><Link to="/wellness?tab=routines">{ask === 1 ? 'One routine needs' : `${ask} routines need`} a date</Link></p>}
      {problem && <p role="alert">{problem}</p>}
    </div>
  )
}
