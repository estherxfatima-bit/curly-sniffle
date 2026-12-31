import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { format } from 'date-fns'
import '../weekly.css'
import '../finance.css'
import '../food.css'
import '../wellness.css'
import { useAuth } from '../hooks/useAuth'
import { useSave } from '../hooks/useSave'
import { useWellness } from '../hooks/useWellness'
import { MOODS, WATER, inOrder, iso, lookBack, times } from '../lib/wellness'
import BeautyCalendar from '../components/wellness/BeautyCalendar'
import CheckIn from '../components/wellness/CheckIn'
import FoodCard from '../components/food/FoodCard'
import Movement, { Dots } from '../components/wellness/Movement'
import Routines, { Routine, RoutineCard } from '../components/wellness/Routines'
import { Body, OldMeals } from '../components/wellness/More'

const TABS = [['overview', 'Overview'], ['food', 'Food'], ['calendar', 'Beauty calendar'], ['routines', 'Routines'], ['movement', 'Movement']], OLD = { workouts: 'movement', hydration: 'overview', dashboard: 'overview', meals: 'notes' }

export default function WellnessPage() {
  const { user } = useAuth(), navigate = useNavigate(), [params, setParams] = useSearchParams(), asked = params.get('tab'), tab = OLD[asked] || (['calendar', 'routines', 'movement', 'body', 'notes'].includes(asked) ? asked : 'overview')
  const well = useWellness(user), { data } = well, { busy, note, run } = useSave(), [open, setOpen] = useState(null), [undo, setUndo] = useState(null)
  const go = id => { if (id === 'food') { navigate('/wellness/food'); return } setUndo(null); setParams(id === 'overview' ? {} : { tab: id }, { replace: true }) }
  if (!data) return <div className="wk mo"><p className="wk-empty">{well.failed ? <>Wellness didn’t load. <button className="wk-link" onClick={well.refresh}>Try again</button></> : 'Loading…'}</p></div>

  const today = iso(new Date()), mood = data.moods.find(m => m.log_date === today)?.mood_score, log = data.logs.find(l => l.log_date === today), sorted = inOrder(data.routines), due = sorted.filter(x => ['due', 'soon'].includes(x.s.state)), ask = sorted.filter(x => x.s.state === 'ask'), next = sorted.find(x => x.s.state === 'later')
  const done = async (r, day) => { await well.routine({ last_done_date: day }, r.id); setUndo({ says: `${r.name} done.`, back: () => well.routine({ last_done_date: r.last_done_date, planned_for: r.planned_for, done_dates: r.done_dates }, r.id) }) }
  const n = times(data.moves), back = lookBack(data), water = Math.round(((log?.hydration_ml || 0) / WATER) * 100), one = open && open !== 'new' ? data.routines.find(r => r.id === open) : null

  return (
    <div className={`wk mo we${tab === 'calendar' ? ' cal' : ''}`}>
      <header className="wk-head mo-head">
        <div><p className="mo-top">{format(new Date(), 'EEEE d MMMM')}</p><div><h1>{mood ? `Feeling ${MOODS[mood - 1][1].toLowerCase()}` : 'How are you today?'}</h1></div></div>
        <div className="mo-more"><div className="mo-two"><p>Slept<b>{log?.sleep_hours == null ? '–' : `${Number(log.sleep_hours) >= 9 ? '9+' : Number(log.sleep_hours) < 5 ? '<5' : Number(log.sleep_hours)} hrs`}</b></p><p>Water<b>{water}%</b></p><p>Moved this week<b>{n === 1 ? 'Once' : n === 0 ? '–' : `${n} times`}</b></p></div>{back && <p>{back}</p>}</div>
      </header>
      <div className="wk-bar-top mo-tabs"><div role="tablist" aria-label="Wellness">{TABS.map(([id, name]) => <button key={id} role="tab" aria-selected={tab === id} aria-pressed={tab === id} onClick={() => go(id)}>{name}</button>)}</div>{tab === 'routines' && data.routines.length > 0 && <button type="button" className="btn btn-career" onClick={() => setOpen('new')}>Add a routine</button>}</div>
      {note}
      {undo && <p className="we-undo" role="status"><span>{undo.says}</span><button type="button" className="wk-link" disabled={busy} onClick={() => run(async () => { await undo.back(); setUndo(null) })}>Undo</button></p>}

      {tab === 'overview' && <>
        <div className="mo-cards we-cards">
          <CheckIn mood={mood} log={log} busy={busy} onMood={v => run(() => well.mood(today, v))} onLog={patch => run(() => well.log(today, patch))} />
          <article className="mo-card we-two"><button type="button" onClick={() => go('routines')}><h2>Routines</h2><span>Open</span></button>
            {due.slice(0, 4).map(({ r, s }) => <Routine key={r.id} r={r} s={s} busy={busy} onDone={d => run(() => done(r, d))} onOpen={() => setOpen(r.id)} />)}
            {!due.length && <p className="wk-quiet">{next ? `Nothing due. Next is ${next.r.name}, ${next.s.says[0].toLowerCase() + next.s.says.slice(1)}.` : data.routines.length ? 'Nothing due.' : 'Wash day, brows, nails, the dentist. Add the things that come round every so often.'}</p>}
            {ask.length > 0 && <button type="button" className="wk-link" onClick={() => go('routines')}>{ask.length === 1 ? `${ask[0].r.name} needs` : `${ask.length} need`} a date</button>}
          </article>
          <FoodCard userId={user.id} today={today} onOpen={() => go('food')} />
          <article className="mo-card we-three"><button type="button" onClick={() => go('movement')}><h2>Movement</h2><span>Open</span></button><Dots moves={data.moves} /></article>
        </div>
        <p className="we-also">Also here: <button type="button" className="wk-link" onClick={() => go('body')}>Body measurements</button><button type="button" className="wk-link" onClick={() => go('notes')}>Old meal notes</button><button type="button" className="wk-link" onClick={() => navigate('/goals')}>Wellness goals</button></p>
      </>}
      {tab === 'calendar' && <BeautyCalendar data={data} well={well} me={user.id} onRoutine={r => setOpen(r.id)} onAddRoutine={() => setOpen('new')} onUndo={setUndo} />}
      {tab === 'routines' && <Routines list={data.routines} busy={busy} onDone={(r, d) => run(() => done(r, d))} onOpen={r => setOpen(r.id)} onAdd={() => setOpen('new')} />}
      {tab === 'movement' && <Movement moves={data.moves} well={well} />}
      {tab === 'body' && <Body userId={user.id} />}
      {tab === 'notes' && <OldMeals userId={user.id} />}
      {(open === 'new' || one) && <RoutineCard key={open} r={one} well={well} onDone={done} onClose={() => setOpen(null)} />}
    </div>
  )
}
