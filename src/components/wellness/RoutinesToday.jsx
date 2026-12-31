import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { addDays, format, parseISO } from 'date-fns'
import '../../energy.css'
import { supabase } from '../../lib/supabase'
import { inOrder, iso } from '../../lib/wellness'
import { useEnergy } from '../../hooks/useEnergy'

const day = d => (d === iso(addDays(new Date(), 1)) ? 'tomorrow' : format(parseISO(d), 'EEEE d MMMM'))

// Routines that are due, small, under the habits on Daily. On a low day they,
// and any workout you'd planned, can go to another day.
export default function RoutinesToday({ userId, date }) {
  const { low } = useEnergy(), [list, setList] = useState([]), [moves, setMoves] = useState([]), [did, setDid] = useState(null), [asking, setAsking] = useState(null), [problem, setProblem] = useState(''), today = iso(new Date()), tomorrow = iso(addDays(new Date(), 1))
  useEffect(() => { let live = true; supabase.from('wellness_routines').select('*').eq('user_id', userId).then(({ data }) => { if (live) setList(data || []) }); return () => { live = false } }, [userId])
  useEffect(() => { if (!low) return; let live = true; supabase.from('workout_logs').select('*').eq('user_id', userId).eq('planned', true).eq('log_date', today).then(({ data }) => { if (live) setMoves(data || []) }); return () => { live = false } }, [userId, low, today])
  if (date !== today) return null
  const save = async (table, x, patch, says, was) => {
    const { data, error } = await supabase.from(table).update(patch).eq('id', x.id).select()
    if (error || !data?.length) { setProblem("That didn't save. Try again."); return }
    const put = l => l.map(y => (y.id === x.id ? data[0] : y))
    setProblem(''); setAsking(null); if (table === 'workout_logs') setMoves(put); else setList(put)
    setDid(says ? { table, x, says, was } : null)
  }
  const due = inOrder(list).filter(x => x.s.state === 'due').slice(0, 3), planned = low ? moves.filter(m => m.planned && m.log_date === today && m.type !== 'rest') : []
  const back = r => ({ last_done_date: r.last_done_date, planned_for: r.planned_for, ...(r.done_dates && { done_dates: r.done_dates }) })
  const later = (r, d) => save('wellness_routines', r, { planned_for: d }, `${r.name} is planned for ${day(d)}.`, back(r))
  if (!due.length && !planned.length && !did) return null
  return (
    <div className="we-today" onClick={e => e.stopPropagation()}>
      {due.length > 0 && <h3>Also due</h3>}
      {due.map(({ r, s }) => <p key={r.id}><Link to="/wellness?tab=routines">{r.name}{low && s.left < 0 ? ` (${s.says})` : ''}</Link><button type="button" onClick={() => save('wellness_routines', r, { last_done_date: today }, `${r.name} done.`, back(r))}>Done</button>
        {low && (asking === r.id ? <><button type="button" onClick={() => later(r, tomorrow)}>Tomorrow</button><input type="date" aria-label={`Do ${r.name} on`} min={tomorrow} onChange={e => { const d = e.target.value; if (d.length === 10 && d >= tomorrow && d < '2100') later(r, d) }} /></> : <button type="button" aria-label={`Do ${r.name} another day`} onClick={() => setAsking(r.id)}>Another day</button>)}</p>)}
      {planned.map(m => <p key={m.id}><span>{m.type} is planned today</span>{m.type !== 'Walk' && <button type="button" onClick={() => save('workout_logs', m, { type: 'Walk' }, `${m.type} is a walk today.`, { type: m.type })}>Make it a walk</button>}<button type="button" onClick={() => save('workout_logs', m, { log_date: tomorrow }, `${m.type} is planned for tomorrow.`, { log_date: today })}>Tomorrow</button></p>)}
      {did && <p role="status"><span>{did.says}</span><button type="button" onClick={() => save(did.table, did.x, did.was)}>Undo</button></p>}
      {problem && <p role="alert">{problem}</p>}
    </div>
  )
}
