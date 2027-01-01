import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { addDays, addMonths, format, isSameWeek, startOfMonth, startOfWeek, subMonths } from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import '../weekly.css'
import '../finance.css'
import '../food.css'
import '../habits.css'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import useConfetti from '../hooks/useConfetti'
import { useEnergy } from '../hooks/useEnergy'
import { useSave } from '../hooks/useSave'
import { useStored } from '../hooks/useStored'
import { AWAY, isExpectedDay, showingUp, simulateHabit, stampCard, wayBack } from '../lib/habitUtils'
import Confetti from '../components/ui/Confetti'
import { HabitPicture } from '../components/shared/Drawn'
import HabitModal from '../components/habits/HabitModal'
import TodayView from '../components/habits/TodayView'
import WeekView from '../components/habits/WeekView'
import MonthView from '../components/habits/MonthView'
import WelcomeBack from '../components/habits/WelcomeBack'
import Stamps from '../components/habits/Stamps'
import Focus from '../components/habits/Focus'

const NOPE = 'That didn’t save. Check your connection and try again.'
const must = ({ data, error }) => { if (error) throw new Error(NOPE); return data }
const VIEWS = [['today', 'Today'], ['week', 'Week'], ['month', 'Month']]
const WORDS = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'], word = n => WORDS[n] || String(n), Word = n => { const w = word(n); return w[0].toUpperCase() + w.slice(1) }
const times = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`

// Every tick there is, however many: the database hands over a thousand at a time.
async function allLogs(id) {
  const out = []
  for (let from = 0; ; from += 1000) {
    const got = must(await supabase.from('habit_logs').select('id, habit_id, log_date, small, created_at').eq('user_id', id).order('created_at').order('id').range(from, from + 999)) || []
    out.push(...got)
    if (got.length < 1000) return out
  }
}

export default function HabitsPage() {
  const { user } = useAuth(), me = user.id, { busy, note, run } = useSave(), kept = useStored(me, 'habits'), mine = kept.value?.[0] || {}, { burst, confettiNode } = useConfetti(), { low } = useEnergy()
  const [data, setData] = useState(null), [failed, setFailed] = useState(false), [view, setView] = useState('today'), [side, setSide] = useState(null), [all, setAll] = useState(false), [rain, setRain] = useState(false)
  const today = new Date(), todayStr = format(today, 'yyyy-MM-dd'), monday = startOfWeek(today, { weekStartsOn: 1 }), [month, setMonth] = useState(() => startOfMonth(new Date())), [week, setWeek] = useState(monday), thisWeek = isSameWeek(week, today, { weekStartsOn: 1 })

  // Insights opens the list of what you're working on.
  const [params, setParams] = useSearchParams(), asked = !!params.get('focus')
  const load = useCallback(async () => {
    try {
      const [habits, logs] = await Promise.all([supabase.from('habits').select('*').eq('user_id', me).order('created_at').then(must), allLogs(me)])
      return { habits: habits || [], logs }
    } catch (e) { console.error('[habits]', e.message); return null }
  }, [me])
  const refresh = async () => { const got = await load(); if (got) setData(got); setFailed(!got) }
  useEffect(() => {
    let live = true
    const go = () => load().then(got => { if (live) { if (got) setData(got); setFailed(!got) } }), back = () => { if (!document.hidden) go() }
    go(); document.addEventListener('visibilitychange', back) // some tick themselves from other pages
    return () => { live = false; document.removeEventListener('visibilitychange', back) }
  }, [load])

  const { logsByHabit, smalls, sims, counts } = useMemo(() => {
    const by = Object.fromEntries((data?.habits || []).map(h => [h.id, new Set()])), few = new Set()
    for (const l of data?.logs || []) { by[l.habit_id]?.add(l.log_date); if (l.small) few.add(`${l.habit_id}:${l.log_date}`) }
    return { logsByHabit: by, smalls: few, sims: Object.fromEntries((data?.habits || []).map(h => [h.id, simulateHabit(h, by[h.id], new Date())])), counts: Object.fromEntries(Object.entries(by).map(([id, s]) => [id, s.size])) }
  }, [data])

  // The run and saved days are worked out from the ticks. Other pages read the copy kept with each habit.
  useEffect(() => {
    for (const h of data?.habits || []) { const s = sims[h.id]; if (s && (h.banked_freezes !== s.banked || h.consecutive_days_count !== s.streak)) supabase.from('habits').update({ banked_freezes: s.banked, consecutive_days_count: s.streak }).eq('id', h.id).then(() => {}) }
  }, [data, sims])

  // The first card carries on from the stamps you already have, and full cards from before don't owe you a treat.
  const { value, save } = kept, total = data?.logs.length
  useEffect(() => { if (value && total !== undefined && value[0]?.had === undefined) save([{ ...value[0], had: Math.floor(total / 20) }]).catch(() => {}) }, [value, total, save])

  if (!data) return <div className="wk hb"><p className="wk-empty">{failed ? <>Your habits didn’t load. <button className="wk-link" onClick={refresh}>Try again</button></> : 'Loading…'}</p></div>

  const { habits, logs } = data, active = habits.filter(h => !h.resting), resting = habits.filter(h => h.resting), up = showingUp(logs.map(l => l.log_date), today), card = stampCard(logs, mine.had)
  // A few times a week is up to you, so those only count towards today once they're done.
  const due = active.filter(h => isExpectedDay(h, today) && (h.frequency_type !== 'times_per_week' || logsByHabit[h.id].has(todayStr))), done = due.filter(h => logsByHabit[h.id].has(todayStr)).length, left = due.length - done
  const back = view === 'today' && !all && active.length > 0 && up.away >= AWAY

  const keep = async patch => { if (!kept.value) throw new Error('That didn’t save. Refresh the page and try again.'); await kept.save([{ ...mine, ...patch }]) }
  const celebrate = () => { setRain(true); setTimeout(() => setRain(false), 100) }
  const tick = (habit, day, small = false, e) => {
    const at = e && { x: e.clientX || e.currentTarget.getBoundingClientRect().x + 40, y: e.clientY || e.currentTarget.getBoundingClientRect().y + 40 }, had = logsByHabit[habit.id].has(day)
    return run(async () => {
      if (had) {
        must(await supabase.from('habit_logs').delete().eq('user_id', me).eq('habit_id', habit.id).eq('log_date', day))
        setData(d => ({ ...d, logs: d.logs.filter(l => l.habit_id !== habit.id || l.log_date !== day) }))
        return
      }
      const [row] = must(await supabase.from('habit_logs').insert({ user_id: me, habit_id: habit.id, log_date: day, small }).select('id, habit_id, log_date, small, created_at'))
      setData(d => ({ ...d, logs: [...d.logs, row] }))
      // The big one is for coming back, finishing the day or filling a card.
      if (up.away >= AWAY && day === todayStr || (day === todayStr && left === 1 && due.includes(habit)) || (!card.waiting && card.left === 1)) celebrate()
      else if (at) burst(at.x, at.y)
    })
  }
  const rest = async (habit, on) => { must(await supabase.from('habits').update({ resting: on }).eq('id', habit.id)); setData(d => ({ ...d, habits: d.habits.map(h => (h.id === habit.id ? { ...h, resting: on } : h)) })) }
  const saveHabit = async form => {
    if (await run(async () => {
      const [x] = must(side.habit ? await supabase.from('habits').update(form).eq('id', side.habit.id).select() : await supabase.from('habits').insert({ user_id: me, ...form }).select())
      if (!x) throw new Error(NOPE)
      setData(d => ({ ...d, habits: d.habits.some(h => h.id === x.id) ? d.habits.map(h => (h.id === x.id ? x : h)) : [...d.habits, x] }))
    })) setSide(null)
  }
  const remove = id => {
    if (!confirm('Delete this habit? Its history and stamps go too, and this can’t be undone. You can rest it instead, which keeps everything.')) return
    run(async () => { must(await supabase.from('habits').delete().eq('id', id)); setSide(null); setData(d => ({ habits: d.habits.filter(h => h.id !== id), logs: d.logs.filter(l => l.habit_id !== id) })) })
  }
  const views = { habits: active, logsByHabit, sims, onToggleLog: (h, day) => tick(h, day), onEdit: habit => setSide({ habit }), onDelete: remove }

  const numbers = logs.length > 0 && (
    <article className="mo-card hb-nums"><h2>{up.comebacks ? `You’ve come back ${times(up.comebacks, 'time')}` : 'How it’s going'}</h2>
      <dl><div><dt>This run</dt><dd>{back ? 'Day 1' : times(up.run, 'day')}</dd></div><div><dt>Best run</dt><dd>{times(up.best, 'day')}</dd></div><div><dt>Ever done</dt><dd>{times(logs.length, 'time')}</dd></div>{!back && up.saved > 0 && <div><dt>Days off saved</dt><dd>{up.saved}</dd></div>}</dl>
      <p className="wk-quiet">{back ? 'Your best run and total are still yours.' : 'One tick keeps the run going. Every five in a row saves you a day off.'}</p></article>)

  return (
    <div className="wk mo hb">
      <Confetti active={rain} />{confettiNode}
      {back ? <WelcomeBack list={wayBack(active, counts, today.getHours())} hour={today.getHours()} busy={busy} onDone={(h, small, e) => tick(h, todayStr, small, e)} onAll={() => setAll(true)} />
        : <header className="wk-head hb-head"><div><div><p>{format(today, 'EEEE d MMMM')}</p><h1>{!active.length ? (habits.length ? 'Everything’s resting' : 'Start with one') : !due.length ? 'Nothing due today' : !left ? 'All done today' : !done ? `${Word(left)} for today` : `${Word(done)} down, ${word(left)} to go`}</h1></div>
          {up.run > 0 && <p className="hb-run"><span>This run</span><b>{times(up.run, 'day')}</b></p>}</div></header>}
      {note}

      {!back && habits.length > 0 && <div className="wk-bar-top"><div role="tablist" aria-label="Habits">{VIEWS.map(([id, name]) => <button key={id} role="tab" aria-selected={view === id} aria-pressed={view === id} onClick={() => setView(id)}>{name}</button>)}</div>
        <button type="button" className="btn fd-more" onClick={() => setSide({ focus: true })}>Choose your focus</button><button type="button" className="btn btn-career" onClick={() => setSide({ habit: null, form: true })}>Add a habit</button></div>}
      {!habits.length && <div className="fd-none"><h2>What’s one thing you’d like to do more often?</h2><p>Small is good. You can add more once it feels easy.</p><button type="button" className="btn btn-career" onClick={() => setSide({ habit: null, form: true })}>Add a habit</button></div>}

      {view === 'today' && !back && active.length > 5 && kept.value && !mine.hushed && <p className="hb-hint"><span>You’ve got {active.length} on the go. Three at a time tends to be easier to keep.</span><span><button type="button" className="wk-link" onClick={() => setSide({ focus: true })}>Rest some</button><button type="button" className="wk-link" disabled={busy} onClick={() => run(() => keep({ hushed: true }))}>I’m happy with these</button></span></p>}

      {view === 'today' && !back && active.length > 0 && <TodayView habits={active} today={today} todayStr={todayStr} monday={monday} logsByHabit={logsByHabit} smalls={smalls} sims={sims} low={low} busy={busy} onTick={tick} onEdit={views.onEdit} onRest={(h, on) => run(() => rest(h, on))} onDelete={remove} />}
      {view === 'today' && <div className="hb-two">{!back && habits.length > 0 && kept.value && <Stamps card={card} habits={habits} treat={mine.treat} busy={busy} onTreat={treat => run(() => keep({ treat }))} onHad={() => run(async () => { await keep({ had: Math.min(mine.had ?? card.full, card.full) + 1, treat: null }); celebrate() })} />}{numbers}</div>}

      {view === 'week' && <><nav className="hb-nav" aria-label="Weeks"><button type="button" aria-label="The week before" onClick={() => setWeek(d => addDays(d, -7))}><ChevronLeft size={20} /></button><b>{format(week, 'd MMM')} to {format(addDays(week, 6), 'd MMM')}</b><button type="button" aria-label="The week after" disabled={thisWeek} onClick={() => setWeek(d => addDays(d, 7))}><ChevronRight size={20} /></button>{!thisWeek && <button type="button" className="wk-link" onClick={() => setWeek(monday)}>This week</button>}</nav>
        <WeekView {...views} weekDays={Array.from({ length: 7 }, (_, i) => addDays(week, i))} todayStr={todayStr} onOpenMonth={() => setView('month')} /></>}
      {view === 'month' && <MonthView {...views} monthDate={month} today={today} onPrevMonth={() => setMonth(d => subMonths(d, 1))} onNextMonth={() => setMonth(d => addMonths(d, 1))} />}

      {view === 'today' && !back && resting.length > 0 && <section className="hb-resting"><h2>Resting</h2><ul>{resting.map(h => <li key={h.id}><HabitPicture emoji={h.emoji} size={34} /><span><b>{h.name}</b><small>Done {times(counts[h.id], 'time')}</small></span><button type="button" className="wk-link" disabled={busy} aria-label={`Bring back ${h.name}`} onClick={() => run(() => rest(h, false))}>Bring back</button></li>)}</ul></section>}

      {(side?.focus || (asked && habits.length > 0)) && <Focus habits={habits} counts={counts} onRest={rest} onClose={() => { setSide(null); if (asked) setParams({}, { replace: true }) }} />}
      {side && 'habit' in side && <HabitModal habit={side.habit} onClose={() => setSide(null)} onSave={saveHabit} onDelete={remove} />}
    </div>
  )
}
