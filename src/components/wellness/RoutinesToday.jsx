import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { inOrder, iso } from '../../lib/wellness'

// Routines that are due, small, under the habits on Daily.
export default function RoutinesToday({ userId, date }) {
  const [list, setList] = useState([]), [done, setDone] = useState(null), [problem, setProblem] = useState(''), today = iso(new Date())
  useEffect(() => { let live = true; supabase.from('wellness_routines').select('*').eq('user_id', userId).then(({ data }) => { if (live) setList(data || []) }); return () => { live = false } }, [userId])
  if (date !== today) return null
  const save = async (r, patch, was) => {
    const { data, error } = await supabase.from('wellness_routines').update(patch).eq('id', r.id).select()
    if (error || !data?.length) { setProblem("That didn't save. Try again."); return }
    setProblem(''); setList(l => l.map(x => (x.id === r.id ? data[0] : x))); setDone(was === undefined ? null : { r, was })
  }
  const due = inOrder(list).filter(x => x.s.state === 'due').slice(0, 3)
  if (!due.length && !done) return null
  return (
    <div className="we-today">
      {due.length > 0 && <h3>Also due</h3>}
      {due.map(({ r }) => <p key={r.id}><Link to="/wellness?tab=routines">{r.name}</Link><button type="button" onClick={() => save(r, { last_done_date: today }, { last_done_date: r.last_done_date, planned_for: r.planned_for, done_dates: r.done_dates })}>Done</button></p>)}
      {done && <p role="status"><span>{done.r.name} done.</span><button type="button" onClick={() => save(done.r, done.was)}>Undo</button></p>}
      {problem && <p role="alert">{problem}</p>}
    </div>
  )
}
