import '../weekly.css'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useSearchParams } from 'react-router-dom'
import { addDays, format, parseISO } from 'date-fns'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { useBusinessSpaces } from '../hooks/useBusinessSpaces'
import { useLook } from '../hooks/useLook'
import { useStored } from '../hooks/useStored'
import useLockBodyScroll from '../hooks/useLockBodyScroll'
import { getQuarterFromDate } from '../lib/constants'
import { iso, mondayOf, plural } from '../lib/partners'
import { VIEWS, addTasks, answer, areaOfGoal, bringForward, categories, change, colourVars, dayNow, doneDays, live, loadWeek, repeatLastWeek, target, unanswered, weekName } from '../lib/weekly'
import { loadSources } from '../lib/weeklySources'
import { timeBlockDay } from '../lib/weeklyTimeBlock'
import AddBar from '../components/weekly/AddBar'
import BringIn from '../components/weekly/BringIn'
import Categories from '../components/weekly/Categories'
import GoalDetailPanel from '../components/weekly/GoalDetailPanel'
import LookBack from '../components/weekly/LookBack'
import PastReviews from '../components/weekly/PastReviews'
import TaskOpen from '../components/weekly/TaskOpen'
import WeeklyReviewModal from '../components/weekly/WeeklyReviewModal'
import { CardsView, KanbanView, ListView, TableView } from '../components/weekly/Views'
import WeeklyAgenda from '../components/calendar/WeeklyAgenda'
import SendToBusiness from '../components/business/SendToBusiness'
import BrainDump from '../components/shared/BrainDump'

const shift = (week, n) => iso(addDays(parseISO(week), n * 7))
const thisMonday = () => iso(mondayOf(new Date()))

function progress(goal, milestones) {
  if (goal.tracking_type === 'metric') return Number(goal.metric_target) > 0 ? Math.min(100, Math.round((Number(goal.metric_current || 0) / Number(goal.metric_target)) * 100)) : 0
  const own = milestones.filter(m => m.goal_id === goal.id)
  return own.length ? Math.round((own.filter(m => m.complete).length / own.length) * 100) : 0
}

export default function WeeklyPage() {
  const { user, session } = useAuth()
  const { spaces, loading: spacesLoading } = useBusinessSpaces()
  const { choice } = useLook()
  const kept = useStored(user.id, 'weekly-page') // 'weekly' is the dashboard's layout
  const mine = kept.value?.[0] || {}
  const [week, setWeek] = useState(thisMonday)
  const [held, setHeld] = useState({ week: null, tasks: [] })
  const [before, setBefore] = useState(null) // last week's tasks, while looking at this week
  const [after, setAfter] = useState([]) // the following week's, while looking back
  const [plans, setPlans] = useState({ goals: [], milestones: [], steps: [], ready: false })
  const [picture, setPicture] = useState(null)
  const [sources, setSources] = useState(null)
  const [mode, setMode] = useState('week') // week | bring | back
  const [bringFrom, setBringFrom] = useState(null)
  const [returnTo, setReturnTo] = useState(null)
  const [picked, setPicked] = useState(null) // a view chosen just for now
  const [open, setOpen] = useState({ id: null })
  const [menu, setMenu] = useState(false)
  const [sheet, setSheet] = useState(null) // reviews | review | cats | off
  const [goalOpen, setGoalOpen] = useState(null)
  const [sending, setSending] = useState(null)
  const [blocking, setBlocking] = useState(false)
  const [problem, setProblem] = useState('')
  const [again, setAgain] = useState(0)
  const [params, setParams] = useSearchParams()
  const latest = useRef(week)

  const current = thisMonday(), isNow = week === current, now = dayNow(week), ready = held.week === week
  const tasks = ready ? held.tasks : [], shown = live(tasks), off = tasks.filter(t => t.dismissed)
  const setTasks = useCallback(work => setHeld(h => ({ ...h, tasks: work(h.tasks) })), [])
  const put = useCallback(row => setTasks(list => (list.some(t => t.id === row.id) ? list : [...list, row])), [setTasks])
  const cats = categories(mine.areas, tasks)
  const old = localStorage.getItem('weeklyViewMode'), view = picked || mine.view || (kept.value && !mine.view && ['cards', 'kanban'].includes(old) ? old : 'list')
  const colours = mine.colours !== false
  const start = parseISO(week), goals = plans.goals.filter(g => g.quarter === getQuarterFromDate(start) && g.year === start.getFullYear())
  const name = isNow ? 'this week' : week === shift(current, 1) ? 'next week' : week === shift(current, -1) ? 'last week' : `week of ${format(start, 'd MMMM')}`
  const title = isNow || [1, -1].some(n => week === shift(current, n)) ? name[0].toUpperCase() + name.slice(1) : weekName(week)

  // ── Loading ──
  useEffect(() => {
    latest.current = week
    let here = true
    ;(async () => {
      try {
        const list = await loadWeek(user.id, week)
        if (!here) return
        setHeld({ week, tasks: list })
        if (week !== current) return
        const [extra, last] = await Promise.all([repeatLastWeek(user.id, week, list), loadWeek(user.id, shift(week, -1))])
        if (!here) return
        if (extra.length) setHeld(h => (h.week === week ? { week, tasks: [...h.tasks, ...extra.filter(x => !h.tasks.some(t => t.id === x.id))] } : h))
        setBefore(last)
      } catch (e) { console.error('[weekly]', e.message); if (here) setProblem("Your week didn't load. Check your connection and try again.") }
    })()
    return () => { here = false }
  }, [user.id, week, current, again])

  useEffect(() => {
    let here = true
    Promise.all([
      supabase.from('goals').select('*').eq('user_id', user.id), supabase.from('milestones').select('*').eq('user_id', user.id).order('sort_order'),
      supabase.from('milestone_tasks').select('*').eq('user_id', user.id).order('sort_order'), supabase.from('profiles').select('image_url').eq('id', user.id).maybeSingle(),
    ]).then(([g, m, s, p]) => { if (here) { setPlans({ goals: g.data || [], milestones: m.data || [], steps: s.data || [], ready: true }); setPicture(p.data?.image_url || null) } })
    return () => { here = false }
  }, [user.id])

  // Looked up when a week opens, and again after bringing things in.
  const ids = tasks.map(t => t.id).join(), hold = mode === 'bring' && !!sources
  useEffect(() => {
    if (!ready || !plans.ready || spacesLoading || hold) return
    let here = true
    const timer = setTimeout(() => loadSources({ userId: user.id, week, tasks, goals, milestones: plans.milestones, steps: plans.steps, spaces }).then(list => { if (here) setSources(list) }), 250)
    return () => { here = false; clearTimeout(timer) }
  }, [ready, ids, plans, spaces, spacesLoading, week, hold, user.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // A priority changed from a nudge, or a request said yes to, shows straight away.
  useEffect(() => {
    const load = () => setAgain(n => n + 1)
    window.addEventListener('tasks:refresh', load)
    return () => window.removeEventListener('tasks:refresh', load)
  }, [])

  function go(to) { setWeek(to); setMode('week'); setOpen({ id: null }); setSources(null); setProblem('') }

  // A link to one task goes to its week and opens it.
  const wanted = params.get('find'), review = params.get('review')
  useEffect(() => {
    if (!wanted) return
    let here = true
    supabase.from('weekly_tasks').select('id, week_start').eq('id', wanted).eq('user_id', user.id).maybeSingle().then(({ data }) => {
      if (!here || !data) return // Spotlight says so if it can't be found
      setWeek(data.week_start); setMode('week'); setOpen({ id: data.id })
      setParams(p => { p.delete('find'); return p }, { replace: true })
    })
    return () => { here = false }
  }, [wanted, user.id, setParams])

  async function lookBack(at = week) {
    setMenu(false)
    try {
      setAfter(await loadWeek(user.id, shift(at, 1)))
      if (at !== week) { setReturnTo(week); go(at) }
      setMode('back')
    } catch { setProblem("That didn't load. Check your connection and try again.") }
  }
  useEffect(() => {
    if (!review || !ready) return
    lookBack() // eslint-disable-line react-hooks/set-state-in-effect
    setParams(p => { p.delete('review'); return p }, { replace: true })
  }, [review, ready]) // eslint-disable-line react-hooks/exhaustive-deps

  // ── Changing things. The page shows it at once and puts it back if it fails. ──
  const merge = (id, patch) => setTasks(list => list.map(t => (t.id === id ? { ...t, ...patch } : t)))
  async function update(task, patch) {
    const was = Object.fromEntries(Object.keys(patch).map(k => [k, task[k]]))
    merge(task.id, patch); setProblem('')
    try { await change(task.id, patch); return true } catch (e) { merge(task.id, was); setProblem(`That didn't save: ${e.message}`); return false }
  }
  const finish = done => ({ complete: done, outcome: null, completed_on: done ? iso(new Date()) : null })
  const tick = task => update(task, finish(!task.complete))
  function tickDay(task, d) {
    const days = doneDays(task).includes(d) ? doneDays(task).filter(x => x !== d) : [...doneDays(task), d].sort(), all = days.length >= target(task)
    return update(task, { done_days: days, ...(all !== !!task.complete ? finish(all) : {}) })
  }
  async function answered(task, a) {
    const patch = await answer(task, a)
    merge(task.id, patch)
    setOpen({ id: null })
    return { ...task, ...patch }
  }
  function move(task, to) {
    if (to === 'done') return tick(task)
    if (!to) return update(task, finish(false))
    setOpen({ id: task.id, start: to })
  }
  async function next(task) {
    try {
      const row = await bringForward(task, shift(week, 1))
      await change(task.id, { archived: true })
      setTasks(list => list.filter(t => t.id !== task.id)); setAfter(list => [...list, row]); setOpen({ id: null })
    } catch (e) { setProblem(`That didn't move: ${e.message}`) }
  }
  const dismiss = async (task, why) => { if (await update(task, { dismissed: true, dismissed_reason: why })) setOpen({ id: null }) }
  async function remove(task) {
    const { error } = await supabase.from('weekly_tasks').delete().eq('id', task.id)
    if (error) return setProblem(`That didn't delete: ${error.message}`)
    setTasks(list => list.filter(t => t.id !== task.id)); setOpen({ id: null })
  }
  const add = async row => { const [made] = await addTasks(user.id, week, [row]); put(made) }
  async function dump(lines, area) {
    if (area) (await addTasks(user.id, week, lines.map(l => ({ specific_task: l, area })))).forEach(put)
    else {
      const { error } = await supabase.from('idea_parking_lot').insert(lines.map(text => ({ user_id: user.id, text, acted_on: false })))
      if (error) throw error
    }
  }
  async function bringIn(item, from) {
    const row = await item.add(from)
    if (latest.current === week) put(row)
    if (item.ask_id) { // someone's waiting to hear
      const me = user.user_metadata?.full_name?.split(' ')[0] || user.email?.split('@')[0]
      fetch('/api/notify', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` }, body: JSON.stringify({ to_user_id: item.ask_id, type: 'task_assigned', title: `${me} said yes`, body: item.title, link: `/partners/${user.id}?find=${item.id}`, source_id: `answer:${item.id}:${crypto.randomUUID()}` }) }).catch(() => {})
      window.dispatchEvent(new CustomEvent('todos:refresh'))
    }
    return row
  }
  async function takeOut(item, row) { await item.undo(row); setTasks(list => list.filter(t => t.id !== row.id)) }
  async function answerBefore(task, a) { const patch = await answer(task, a), full = { ...task, ...patch }; setBefore(list => (list || []).map(t => (t.id === task.id ? full : t))); return full }
  async function bringNext(task) {
    const row = await bringForward(task, shift(week, 1))
    setAfter(list => [...list, row]); merge(task.id, { business_item_id: null, partner_assignment_id: null })
  }
  async function keep(change_) {
    try { await kept.save([{ id: 'weekly', ...mine, ...change_ }]) } catch (e) { setProblem(e.message); throw e }
  }
  async function block() {
    setMenu(false); setBlocking(true); setProblem('')
    try {
      const done = await timeBlockDay({ tasks, session, userId: user.id })
      done.forEach(({ id, ...patch }) => merge(id, patch))
      if (!done.length) setProblem('Nothing left to time-block for today.')
    } catch (e) { setProblem(`That didn't work: ${e.message}`) }
    setBlocking(false)
  }
  const bring = from => { setBringFrom(from); setMode('bring'); setOpen({ id: null }) }

  // ── The page ──
  const late = isNow && before ? unanswered(before).length : 0, left = unanswered(tasks).length
  const linked = shown.filter(t => goals.some(g => g.id === t.goal_id)).length
  const actions = { update, tickDay, answered, next, dismiss, remove, toBusiness: spaces.length ? setSending : null }
  const inside = t => <TaskOpen key={t.id} task={t} now={now} cats={cats} goals={plans.goals.filter(g => goals.includes(g) || g.id === t.goal_id)} userId={user.id} start={open.start} actions={actions} />
  const panel = ['cards', 'kanban'].includes(view) && shown.find(t => t.id === open.id)
  const same = { tasks: shown, cats, goals: plans.goals, colours, now, open: open.id, onOpen: id => setOpen({ id }), onTick: tick, inside }
  const photo = choice.header === 'none' ? null : picture

  if (mode === 'back') return (
    <div className="wk">
      {problem && <p className="wk-error" role="alert">{problem}</p>}
      {ready && <LookBack key={week} tasks={tasks} nextName={shift(week, 1) === current ? 'this week' : 'next week'} inNext={t => after.some(a => a.carried_from === t.id)} onAnswer={answered} onBring={bringNext} onReview={() => setSheet('review')}
        onClose={() => { if (returnTo) { go(returnTo); setReturnTo(null) } else setMode('week') }} />}
      {sheet === 'review' && <WeeklyReviewModal weekStart={week} onClose={() => setSheet(null)} />}
    </div>
  )

  return (
    <div className="wk">
      <header className={`wk-head ${photo ? 'photo' : ''}`}>
        <div>
          <nav aria-label="Weeks"><button aria-label="The week before" onClick={() => go(shift(week, -1))}><ChevronLeft size={20} /></button><span>{weekName(week)}</span><button aria-label="The week after" onClick={() => go(shift(week, 1))}><ChevronRight size={20} /></button>{!isNow && <button className="wk-today" onClick={() => go(current)}>This week</button>}</nav>
          <div><h1>{title}</h1><p>{!ready ? 'Loading…' : shown.length ? `${shown.filter(t => t.complete).length} of ${shown.length} done` : 'Nothing planned yet'}</p></div>
        </div>
        {photo && <img src={photo} alt="" onError={() => setPicture(null)} />}
      </header>

      {problem && <p className="wk-error" role="alert">{problem}</p>}
      {late > 0 && mode === 'week' && <p className="wk-ask"><span>{late === 1 ? 'One task from last week still needs' : `${late} tasks from last week still need`} an answer.</span><button className="btn btn-career" onClick={() => lookBack(shift(week, -1))}>Look back</button></p>}
      {!late && isNow && now === 6 && left > 0 && mode === 'week' && <p className="wk-ask"><span>The week’s nearly over. How did {left === 1 ? 'the last one' : `these ${left}`} go?</span><button className="btn btn-career" onClick={() => lookBack()}>Look back</button></p>}

      <section className="wk-goals" aria-label="Goals this quarter">
        <header><h2>Your goals this quarter</h2>{goals.length > 0 && shown.length > 0 && <p>{linked} of {plural(shown.length, 'task')} linked</p>}</header>
        {plans.ready && !goals.length && <p className="wk-quiet">No goals for this quarter yet. <Link to="/goals">Set one</Link></p>}
        <div>{goals.map(g => {
          const own = shown.filter(t => t.goal_id === g.id), done = own.filter(t => t.complete).length, cat = cats.find(c => c.id === areaOfGoal(g))
          return (
            <article key={g.id} className={colours ? 'colour' : ''} style={colours && cat ? colourVars(cat.colour) : undefined}>
              <button type="button" onClick={() => setGoalOpen(g)}>{g.primary_goal}</button>
              <div className="wk-bar" role="img" aria-label={`${progress(g, plans.milestones)}% there`}><i style={{ width: `${progress(g, plans.milestones)}%` }} /></div>
              {own.length ? <p>{plural(own.length, 'task')}, {done === own.length ? 'done' : `${done || 'none'} done`}</p> : <button type="button" className="wk-link" onClick={() => bring('goals')}>Nothing {isNow ? 'this week' : 'planned'}</button>}
            </article>
          )
        })}</div>
      </section>

      {mode === 'bring' ? (
        <BringIn key={week} sources={sources} name={name} cats={cats} start={bringFrom} onAdd={bringIn} onUndo={takeOut} onAnswer={answerBefore} onDump={dump} onClose={() => setMode('week')} />
      ) : <>
        <AddBar cats={cats} goals={goals} name={name} onAdd={add} onBringIn={() => bring(null)} />
        <div className="wk-bar-top">
          <div role="group" aria-label="View">{VIEWS.map(([id, label]) => <button type="button" key={id} aria-pressed={view === id} onClick={() => { setPicked(id); setOpen({ id: null }) }}>{label}</button>)}</div>
          <button type="button" className="wk-switch" role="switch" aria-checked={colours} disabled={!kept.value} onClick={() => keep({ colours: !colours }).catch(() => {})}>Colours</button>
          {kept.value && ((mine.view || 'list') === view ? <span className="wk-quiet">Your default</span> : <button type="button" className="wk-link" onClick={() => keep({ view }).catch(() => {})}>Make this my default</button>)}
          <div className="wk-menu">
            <button type="button" className="wk-link" aria-expanded={menu} onClick={() => setMenu(!menu)}>{blocking ? 'Time-blocking…' : 'More'}</button>
            {menu && <><div className="wk-shade" onClick={() => setMenu(false)} /><div role="menu">
              {[['Look back on the week', () => lookBack()], ['Write a weekly review', () => setSheet('review')], ['Past reviews', () => setSheet('reviews')], ['Categories and colours', () => setSheet('cats')], isNow && ['Time-block my day', block], off.length > 0 && [`No longer needed (${off.length})`, () => setSheet(sheet === 'off' ? null : 'off')]].filter(Boolean).map(([label, work]) => <button key={label} role="menuitem" onClick={() => { setMenu(false); work() }}>{label}</button>)}
            </div></>}
          </div>
        </div>
        {!ready ? <p className="wk-quiet">Loading…</p> : !shown.length ? <p className="wk-empty">Nothing on the list for {name}. Type a task above, or <button type="button" className="wk-link" onClick={() => bring(null)}>bring some in</button>.</p>
          : view === 'table' ? <TableView {...same} /> : view === 'cards' ? <CardsView {...same} /> : view === 'kanban' ? <KanbanView {...same} onMove={move} /> : <ListView {...same} />}
        {sheet === 'off' && off.length > 0 && <section className="wk-off"><h2>No longer needed</h2>{off.map(t => <div key={t.id}><p><b>{t.specific_task}</b><small>{t.dismissed_reason || 'No reason given'}</small></p><button type="button" className="wk-link" onClick={() => update(t, { dismissed: false, dismissed_reason: null })}>Put it back</button></div>)}</section>}
      </>}

      <div className="wk-foot">
        <section className="card"><header><h2>This week’s calendar</h2><Link to="/calendar">Open calendar</Link></header><WeeklyAgenda weekStart={week} /></section>
        <BrainDump />
      </div>

      {panel && <Side title={panel.specific_task} onClose={() => setOpen({ id: null })}>{inside(panel)}</Side>}
      {goalOpen && <GoalDetailPanel goal={goalOpen} milestones={plans.milestones} weekTasks={tasks} onClose={() => setGoalOpen(null)} />}
      {sending && <SendToBusiness from="week" source={sending} onSent={row => merge(row.id, row)} onClose={() => setSending(null)} />}
      {sheet === 'review' && <WeeklyReviewModal weekStart={week} onClose={() => setSheet(null)} />}
      {sheet === 'reviews' && <PastReviews onClose={() => setSheet(null)} />}
      {sheet === 'cats' && <Categories cats={cats} used={tasks.map(t => t.area)} onClose={() => setSheet(null)} onSave={async areas => { await keep({ areas }); setSheet(null) }} />}
    </div>
  )
}

function Side({ title, onClose, children }) {
  useLockBodyScroll()
  useEffect(() => {
    const key = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])
  return createPortal(<div className="wk-side" onClick={onClose}><aside className="wk" role="dialog" aria-label={title} onClick={e => e.stopPropagation()}><header><h2>{title}</h2><button type="button" aria-label="Close" onClick={onClose}><X size={20} /></button></header>{children}</aside></div>, document.body)
}
