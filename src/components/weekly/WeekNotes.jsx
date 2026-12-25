import { useEffect, useState } from 'react'
import { addDays, format, parseISO } from 'date-fns'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { generateWeeklyReviewSummary } from '../../lib/aiLog'
import { getQuarterYear } from '../../lib/constants'
import { iso } from '../../lib/partners'
import { live, stateOf } from '../../lib/weekly'

const ENERGY = ['Drained', 'Low', 'Okay', 'Good', 'Full of energy']
const WEEKS = 8

// The end of looking back: energy, one win and one thing to drop. What got done
// and what didn't is filled in from the tasks, so nobody writes it out twice.
// Reasons kept private are left out.
export default function WeekNotes({ week, tasks, onDone }) {
  const { user } = useAuth()
  const [rows, setRows] = useState(null)
  const [energy, setEnergy] = useState(null)
  const [win, setWin] = useState('')
  const [drop, setDrop] = useState('')
  const [summary, setSummary] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const weeks = Array.from({ length: WEEKS }, (_, i) => iso(addDays(parseISO(week), (i + 1 - WEEKS) * 7)))
  const before = rows?.find(r => r.week_start === week)

  useEffect(() => {
    let here = true
    supabase.from('weekly_reviews').select('*').eq('user_id', user.id).gte('week_start', iso(addDays(parseISO(week), (1 - WEEKS) * 7))).lte('week_start', week).then(({ data, error: failed }) => {
      if (!here) return
      if (failed) return setError("Your notes for this week didn't load. Try again in a moment.")
      const own = data.find(r => r.week_start === week)
      setRows(data); setEnergy(own?.energy_level ?? null); setWin(own?.one_win || ''); setDrop(own?.one_to_drop || ''); setSummary(own?.ai_summary || '')
    })
    return () => { here = false }
  }, [week, user.id])

  const list = live(tasks), done = list.filter(t => t.complete).map(t => t.specific_task).join(', ')
  const not = list.filter(t => !t.complete && stateOf(t)).map(t => `${t.specific_task}${t.notes && !t.noteIsMine ? `: ${t.notes}` : ''}`).join('\n')

  async function save(extra = {}) {
    const row = { user_id: user.id, week_start: week, energy_level: energy, one_win: win.trim() || null, one_to_drop: drop.trim() || null, shipped: done || before?.shipped || null, didnt_ship: not || before?.didnt_ship || null, ...extra }
    const { error: failed } = await supabase.from('weekly_reviews').upsert(row, { onConflict: 'user_id,week_start' })
    if (failed) throw failed
    // A win also goes into the quarter's wins, once.
    if (row.one_win && row.one_win !== (before?.one_win || null)) {
      const { error: lost } = await supabase.from('quarterly_wins').insert({ user_id: user.id, quarter: getQuarterYear(), text: row.one_win })
      if (lost) throw lost
    }
    setRows(r => [...(r || []).filter(x => x.week_start !== week), row])
  }
  async function go(what, work) {
    setBusy(what); setError('')
    try { await work() } catch (e) { setError(`That didn't work: ${e.message}`) }
    setBusy('')
  }
  const finish = e => { e.preventDefault(); go('save', async () => { await save(); onDone() }) }
  const sum = () => go('sum', async () => {
    const text = await generateWeeklyReviewSummary(user.id, { shipped: done || 'Nothing', didntShip: not || 'Nothing', energyLevel: energy ?? 'not given', oneWin: win || 'not given', oneToDrop: drop || 'not given' })
    await save({ ai_summary: text }); setSummary(text)
  })

  const past = weeks.map(w => (w === week ? energy : rows?.find(r => r.week_start === w)?.energy_level) ?? null), low = past.slice(-2).every(v => v && v <= 2)
  return (
    <form className="wk-notes" onSubmit={finish}>
      <div className="wk-energy">
        <h2 id="wk-energy">How was your energy?</h2>
        <div role="group" aria-labelledby="wk-energy">{ENERGY.map((name, i) => <button type="button" key={name} aria-pressed={energy === i + 1} onClick={() => setEnergy(i + 1)}>{name}</button>)}</div>
        {past.filter(Boolean).length > 1 && <div className="wk-energy-past" role="img" aria-label={`Energy over ${WEEKS} weeks`}>{past.map((v, i) => <i key={weeks[i]} style={{ height: v ? 6 + v * 8 : 4 }} className={v ? '' : 'none'} title={`Week of ${format(parseISO(weeks[i]), 'd MMM')}: ${v ? ENERGY[v - 1] : 'not logged'}`} />)}</div>}
        {low && <p>Two low weeks in a row. It might help to plan less for the next one.</p>}
      </div>
      <label>One win<input value={win} maxLength={300} placeholder="Something you’re proud of" onChange={e => setWin(e.target.value)} /></label>
      <label>One thing to drop<input value={drop} maxLength={300} placeholder="Optional" onChange={e => setDrop(e.target.value)} /></label>
      {summary && <p className="wk-summary">{summary}</p>}
      {error && <p className="wk-error" role="alert">{error}</p>}
      <p className="wk-turn"><button className="btn btn-career" disabled={!rows || !!busy}>{busy === 'save' ? 'Saving…' : 'Save and finish'}</button><button type="button" className="wk-link" disabled={!rows || !!busy} onClick={sum}>{busy === 'sum' ? 'Summing up…' : summary ? 'Sum it up again' : 'Sum up my week'}</button><button type="button" className="wk-link" onClick={onDone}>Skip</button></p>
    </form>
  )
}
