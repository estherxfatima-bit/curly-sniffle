import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation } from 'react-router-dom'
import { format, parseISO, startOfWeek } from 'date-fns'
import '../../weekly.css'
import '../../daily.css'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { useTimer } from '../../hooks/useTimer'
import { useStored } from '../../hooks/useStored'
import { useBusinessSpaces } from '../../hooks/useBusinessSpaces'
import { paths } from '../../lib/business'
import { PRIORITY_LABELS, PRIORITY_LEVELS, getQuarterFromDate, priorityRank } from '../../lib/constants'
import { deleteCalendarEvent } from '../../lib/googleCalendar'
import { autoPullToday } from '../../lib/businessPull'
import { colourVars, live } from '../../lib/weekly'
import { loadSources } from '../../lib/weeklySources'
import * as T from '../../lib/todos'
import { BEFORE, USUAL, readWhen, sayTime, timed } from '../../lib/when'
import { SIZES, lowDay, sizeOf, upDay } from '../../lib/energy'
import { useEnergy } from '../../hooks/useEnergy'
import '../../energy.css'
import Ring from '../ui/Ring'
import SendToBusiness from '../business/SendToBusiness'
import BringIn from '../weekly/BringIn'
import Categories from '../weekly/Categories'
import { High, Mark } from '../weekly/bits'
import TaskCarryoverModal from './TaskCarryoverModal'
import TimeBlockModal from './TimeBlockModal'
import TimerWidget from './TimerWidget'
import TodoOpen, { Pick } from './TodoOpen'
import useConfetti from '../../hooks/useConfetti'

let askedOn = null // the day we last asked about what's left, so changing day and back doesn't ask again

export default function DailyTodos({ date, weekTasks = [], onDateChange, onWeekChange }) {
  const { user, session } = useAuth(), timing = useTimer()?.timer?.todoId, { spaces } = useBusinessSpaces(), { burst, confettiNode } = useConfetti()
  const today = format(new Date(), 'yyyy-MM-dd'), week = format(startOfWeek(parseISO(date), { weekStartsOn: 1 }), 'yyyy-MM-dd')
  const [held, setHeld] = useState({ date: null, list: [] }), [failed, setFailed] = useState(false), [problem, setProblem] = useState(''), [went, setWent] = useState('')
  const [text, setText] = useState(''), [row, setRow] = useState({ category: null, priority_level: null, effort: null, time: undefined, before: USUAL }), [typing, setTyping] = useState(false), [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(null), [showDone, setShowDone] = useState(false), [filter, setFilter] = useState(null) // null when closed, else { category, priority }
  const [saved, setSaved] = useState([]), [plans, setPlans] = useState({ goals: [], milestones: [], steps: [] }), [prefs, setPrefs] = useState({ start: '09:00', end: '19:00', ticksWeek: true })
  const [left, setLeft] = useState(null), [bring, setBring] = useState(null), [panel, setPanel] = useState(null) // panel: { kind, todo }
  const { low, up, setPlan } = useEnergy(), [when, setWhen] = useState(false), [moved, setMoved] = useState(null), [putOff, setPutOff] = useState([]), [showOff, setShowOff] = useState(false)
  const colours = useStored(user.id, 'weekly-page').value?.[0]?.colours !== false
  const at = useRef(date)
  useEffect(() => { at.current = date }, [date])

  const load = useCallback(async () => {
    try { const list = await T.loadDay(user.id, date, today); if (at.current === date) { setHeld({ date, list }); setFailed(false) } } catch { if (at.current === date) setFailed(true) }
  }, [user.id, date, today])
  useEffect(() => { load() }, [load]) // eslint-disable-line react-hooks/set-state-in-effect
  useEffect(() => {
    window.addEventListener('todos:refresh', load)
    return () => window.removeEventListener('todos:refresh', load)
  }, [load])

  useEffect(() => {
    let here = true
    const mine = name => supabase.from(name).select('*').eq('user_id', user.id)
    T.loadCategories(user.id).then(c => { if (here) setSaved(c) }).catch(() => {})
    Promise.all([mine('goals'), mine('milestones').order('sort_order'), mine('milestone_tasks').order('sort_order'), supabase.from('user_preferences').select('*').eq('user_id', user.id).maybeSingle()]).then(([g, m, s, p]) => {
      if (!here) return
      setPlans({ goals: g.data || [], milestones: m.data || [], steps: s.data || [] })
      if (p.data) setPrefs({ start: p.data.working_hours_start, end: p.data.working_hours_end, ticksWeek: p.data.auto_complete_linked_tasks ?? true })
    })
    return () => { here = false }
  }, [user.id])

  // What's left from earlier days is asked about once, when today opens.
  useEffect(() => {
    if (date !== today || askedOn === `${user.id}${today}`) return
    askedOn = `${user.id}${today}`
    T.loadLeft(user.id, today).then(list => { if (list.length) setLeft(list) }).catch(() => {})
  }, [user.id, date, today])

  // When you're up for it, offer what you put off.
  useEffect(() => {
    if (!up || date !== today) return
    let here = true
    T.loadPutOff(user.id, today).then(l => { if (here) setPutOff(l) }).catch(() => {})
    return () => { here = false }
  }, [up, user.id, date, today, moved])

  // Business tasks that are due come in by themselves, if that's switched on.
  useEffect(() => {
    if (date !== today || !spaces.length) return
    autoPullToday({ userId: user.id, spaces, date: today }).then(added => { if (added) load() })
  }, [user.id, date, today, spaces, load])

  // A link to one to-do goes to its day and shows it, finished or not.
  const wanted = new URLSearchParams(useLocation().search).get('find')
  useEffect(() => {
    if (!wanted || wanted === 'requests') return
    supabase.from('daily_todos').select('id, date, complete').eq('id', wanted).eq('user_id', user.id).maybeSingle().then(({ data }) => {
      if (!data) return
      setFilter(null); if (data.complete) setShowDone(true)
      if (data.date !== at.current) onDateChange?.(data.date)
    })
  }, [wanted, user.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const ready = held.date === date, todos = ready ? held.list : [], cats = T.withUsed(saved, todos), catOf = t => cats.find(c => c.id === t.category) || { name: t.category || 'Personal', colour: '#5b5047' }
  const year = parseISO(date).getFullYear(), quarter = getQuarterFromDate(parseISO(date)), goals = plans.goals.filter(g => g.year === year && (g.quarter === quarter || g.quarter === 'Year') && g.tracking_type !== 'metric')
  const setTodos = change => setHeld(h => (h.date === date ? { date, list: change(h.list) } : h))
  const say = (what, e) => setProblem(`${what}: ${e.message}`)

  // So a to-do pulled from Business can link back to it — just its area_id, fetched once per task.
  const [bizAreas, setBizAreas] = useState({})
  const bizIds = [...new Set(todos.filter(t => t.business_item_id).map(t => t.business_item_id))].join(',')
  useEffect(() => {
    const need = bizIds ? bizIds.split(',').filter(id => !(id in bizAreas)) : []
    if (!need.length) return
    let here = true
    supabase.from('business_items').select('id, area_id').in('id', need).then(({ data }) => {
      if (here && data) setBizAreas(prev => ({ ...prev, ...Object.fromEntries(data.map(r => [r.id, r.area_id])) }))
    })
    return () => { here = false }
  }, [bizIds, bizAreas])
  const bizLink = t => t.business_item_id && bizAreas[t.business_item_id] && <Link to={paths.task({ id: t.business_item_id, area_id: bizAreas[t.business_item_id] })} className="wk-link td-biz" title="Open in Business" onClick={e => e.stopPropagation()}>Open in Business</Link>

  // The list changes at once and goes back if it didn't save.
  async function update(todo, patch) {
    const was = Object.fromEntries(Object.keys(patch).map(k => [k, todo[k]])), put = p => setTodos(list => list.map(t => (t.id === todo.id ? { ...t, ...p } : t))), ticked = 'complete' in patch
    const all = ticked ? { ...patch, completed_on: patch.complete ? date : null } : patch
    put(all); setProblem('')
    try { const saved = await T.change(todo.id, all); if (saved) put(saved) } catch (e) { put({ ...was }); return say('That didn’t save', e) }
    if (ticked && todo.weekly_task_ref_id && prefs.ticksWeek) try { await T.tickWeek(todo, patch.complete); onWeekChange?.() } catch (e) { say('It’s ticked here, but not on your week', e) }
  }
  // A time in the title is used unless you change it or clear it.
  const found = text.trim() && date >= today ? readWhen(text.trim(), date) : null, typed = row.time === '' ? null : found, time = row.time ?? found?.time ?? ''
  async function add(e) {
    e.preventDefault()
    if (!text.trim() || busy) return
    setBusy(true); setProblem('')
    try {
      const on = typed?.date || date, rest = { category: row.category || filter?.category || 'Personal', priority_level: row.priority_level, effort: row.effort, ...(time && timed(time, row.before)), ...(typed?.length && { duration_minutes: typed.length }) }
      const [made] = await T.addTodos(user.id, on, [{ ...rest, text: typed ? typed.text : text.trim() }])
      if (on === date) setTodos(list => [...list, made])
      setWent(on === date ? '' : `Added to ${T.dayName(on, today)}.`)
      setText(''); setRow({ category: row.category, priority_level: null, effort: null, time: undefined, before: row.before }) // the next one is often the same kind of thing
    } catch (err) { say('That didn’t save', err) }
    setBusy(false)
  }
  async function main(todo) {
    try { await T.makeMain(user.id, date, todo?.id); setTodos(list => list.map(t => ({ ...t, pinned: t.id === todo?.id }))); setOpen(null) } catch (e) { say('That didn’t save', e) }
  }
  async function pickMain(id) {
    const task = weekTasks.find(t => t.id === id)
    if (!task) return main(todos.find(t => t.id === id))
    try {
      const [made] = await T.addTodos(user.id, date, [{ text: task.specific_task, category: T.fromArea(task.area), priority_level: task.priority_level, goal_id: task.goal_id, milestone_id: task.milestone_id, weekly_task_ref_id: task.id, business_item_id: task.business_item_id, is_private: task.is_private ?? false, pinned: true }])
      setTodos(list => [...list, made])
    } catch (e) { say('That didn’t save', e) }
  }
  async function move(todo, to) {
    try { await T.moveTo(user.id, [todo], to); setOpen(null); load() } catch (e) { say('That didn’t move', e) }
  }
  // Several at once, with a way back.
  async function shift(list, to) {
    setProblem('')
    try { const made = await T.moveTo(user.id, list, to); setMoved({ list, made, to }); setWhen(false); setShowOff(false); setOpen(null); load() } catch (e) { say('That didn’t move', e) }
  }
  async function unshift() { try { await T.unmove(moved.made, moved.list); setMoved(null); load() } catch (e) { say('That didn’t go back', e) } }
  async function remove(todo) {
    try { await T.remove(todo.id) } catch (e) { return say('That didn’t delete', e) }
    setTodos(list => list.filter(t => t.id !== todo.id)); setOpen(null)
    if (todo.google_event_id) deleteCalendarEvent(session, todo.google_event_id).catch(() => {})
  }
  async function settle(choice) { // { today: [], later: [], drop: [] }
    if (choice.later.length) await T.keepForLater(user.id, choice.later)
    if (choice.today.length) await T.moveTo(user.id, choice.today, today)
    const away = [...choice.later, ...choice.drop]
    if (away.length) await T.putAway(away)
    setLeft(null); load()
  }
  function bringIn() {
    setBring({ sources: null })
    loadSources({ userId: user.id, week, day: date, tasks: todos, goals: goals.filter(g => g.quarter !== 'Year'), milestones: plans.milestones, steps: plans.steps, spaces }).then(sources => setBring(b => b && { sources }))
  }
  async function dump(lines, category) {
    if (category) {
      for (const l of lines) { const w = T.fromTitle(l, date), [made] = await T.addTodos(user.id, w.date, [{ ...w.row, category }]); if (w.date === date) setTodos(list => [...list, made]) }
      return
    }
    const { error } = await supabase.from('idea_parking_lot').insert(lines.map(t => ({ user_id: user.id, text: t, acted_on: false })))
    if (error) throw error
  }
  async function saveCats(list) { setSaved(await T.saveCategories(user.id, saved, list)); setPanel(null) }
  async function blocked(changes) {
    for (const c of changes) await update(todos.find(t => t.id === c.todoId), { scheduled_time: c.scheduled_time, google_event_id: c.google_event_id })
    setPanel(null)
  }

  const here = todos.filter(t => !t.archived), done = here.filter(t => t.complete), urgent = here.filter(t => !t.complete && t.priority_level === 'urgent').length
  const top = here.find(t => t.pinned), fits = t => !filter || ((!filter.category || t.category === filter.category) && (!filter.priority || (filter.priority === 'none' ? !t.priority_level : t.priority_level === filter.priority)))
  const rest = T.inOrder(todos.filter(t => t !== top && fits(t))), openOnes = rest.filter(t => !t.complete && !t.archived), hidden = rest.filter(t => t.complete || t.archived), shown = showDone || date < today ? [...openOnes, ...hidden] : openOnes
  // Your energy only changes what's shown first. Everything stays on the list.
  const trimmed = low && date === today && !(filter?.category || filter?.priority) ? lowDay(openOnes, timing) : null, wait = trimmed?.wait || []
  const listed = trimmed ? [...trimmed.now, ...shown.filter(t => !openOnes.includes(t))] : up && date === today ? [...upDay(openOnes), ...shown.filter(t => !openOnes.includes(t))] : shown
  // The line under the energy button says what this came to. A filter doesn't change it.
  const all = T.inOrder(here.filter(t => t !== top && !t.complete)), split = lowDay(all, timing), tally = ready && date === today ? [split.now.length + (top && !top.complete ? 1 : 0), split.wait.length, here.filter(t => !t.complete && sizeOf(t) === 'big').length, putOff.length].join() : ''
  useEffect(() => { const [now, wait, big, off] = tally.split(',').map(Number); setPlan(tally ? { now, wait, big, off } : null) }, [tally, setPlan])
  const day = T.dayName(date, today), heading = date === today ? 'Today’s to-dos' : `${day[0].toUpperCase()}${day.slice(1)}’s to-dos`, filtering = filter && (filter.category || filter.priority)
  const fromWeek = live(weekTasks).filter(t => !t.complete && !t.outcome && (t.priority || ['urgent', 'high'].includes(t.priority_level)) && !here.some(x => x.weekly_task_ref_id === t.id)).sort((a, b) => priorityRank(a.priority_level) - priorityRank(b.priority_level))
  const choices = here.filter(t => !t.complete && !t.pinned), spare = saved.length ? saved : cats
  const actions = { update, main, timer: todo => setPanel({ kind: 'timer', todo }), move, toBusiness: spaces.length ? todo => setPanel({ kind: 'send', todo }) : null, remove }
  const inside = t => open === t.id && <TodoOpen key={t.id} todo={t} cats={cats} goals={goals} timing={timing === t.id} today={today} actions={actions} />
  const tick = t => <button type="button" className="wk-tick" aria-pressed={!!t.complete} aria-label={`${t.complete ? 'Not finished after all' : 'Done'}: ${t.text}`} onClick={e => { if (!t.complete) burst(e.clientX, e.clientY); update(t, { complete: !t.complete }) }}><Mark state={t.complete ? 'done' : ''} /></button>
  const about = t => {
    const subs = t.subtasks || [], bits = [timing === t.id && 'Timing now', t.archived && 'Moved to another day', t.scheduled_time && `At ${sayTime(t.scheduled_time)}`, t.remind_at && !t.complete && !t.archived && (t.reminded_at ? '' : t.remind_before ? `Reminder ${BEFORE.find(b => b[0] === t.remind_before)?.[1] || 'set'}` : 'Reminder on'), t.duration_minutes && T.lengthOf(t.duration_minutes), subs.length > 0 && `${subs.filter(s => s.complete).length} of ${subs.length} steps`,
      t.carried_from && !t.archived && `Left from ${T.dayName(t.carried_from, today)}`, t.from_nudge && 'From a nudge', t.weekly_task_ref_id && 'On this week’s list', t.business_item_id && 'Also in Business', t.is_private && !t.business_item_id && 'Only you see this'].filter(Boolean)
    return <>{bits.length > 0 && <small>{bits.join(', ')}</small>}{(t.notes || t.completion_note) && open !== t.id && <small className="td-note">{t.notes || t.completion_note}</small>}</>
  }
  const starts = t => trimmed && openOnes.length > 1 && !top && t === trimmed.start && <em className="td-start">Start here</em>
  const pill = t => <span className={`wk-pill ${colours ? 'colour' : ''}`} style={colours ? colourVars(catOf(t).colour) : undefined}>{catOf(t).name}</span>

  const item = t => (
    <article key={t.id} data-find={t.id} className={`${t.complete ? 'done' : ''} ${t.archived ? 'moved' : ''} ${open === t.id ? 'is-open' : ''}`}>
    <div className="td-row">{tick(t)}<button type="button" className="wk-name" aria-expanded={open === t.id} onClick={() => setOpen(open === t.id ? null : t.id)}><b>{t.text}</b>{about(t)}</button>{!t.complete && <High task={t} />}{starts(t)}{pill(t)}{bizLink(t)}</div>
    {inside(t)}
    </article>)

  return (
    <div className="wk td">
      {confettiNode}
      <header>
        <div><h2>{heading}</h2>{ready && here.length > 0 && <p>{done.length} of {here.length} done{urgent ? `, ${urgent} urgent` : ''}</p>}</div>
        {ready && here.length > 0 && <Ring pct={Math.round((done.length / here.length) * 100)} size={92} />}
      </header>

      {top ? (
        <div className={`td-main ${colours ? 'colour' : ''} ${top.complete ? 'done' : ''}`} data-find={top.id} style={colourVars(catOf(top).colour)}>
          <div className="td-row">{tick(top)}<button type="button" className="wk-name" aria-expanded={open === top.id} onClick={() => setOpen(open === top.id ? null : top.id)}><small>Most important</small><b>{top.text}</b>{about(top)}</button><High task={top} />{pill(top)}{bizLink(top)}</div>
          {inside(top)}
        </div>
      ) : ready && choices.length + fromWeek.length > 0 && date >= today && (
        <label className="td-main none"><span>What matters most {day}?</span><select value="" onChange={e => pickMain(e.target.value)}><option value="" disabled>Choose one</option>
          {choices.length > 0 && <optgroup label="On this list">{T.inOrder(choices).map(t => <option key={t.id} value={t.id}>{t.text}</option>)}</optgroup>}
          {fromWeek.length > 0 && <optgroup label="From this week">{fromWeek.map(t => <option key={t.id} value={t.id}>{t.specific_task}</option>)}</optgroup>}</select></label>
      )}

      <form className={`wk-add ${typing || text ? 'open' : ''}`} onSubmit={add} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setTyping(false) }}>
        <div><input aria-label="Add a to-do" placeholder="What needs doing?" maxLength={300} value={text} onFocus={() => setTyping(true)} onChange={e => { setText(e.target.value); setWent('') }} />
          <button type="button" className="wk-link" onClick={bringIn}>Bring in</button><button className="btn btn-career" disabled={busy || !text.trim()}>{busy ? 'Adding…' : 'Add'}</button></div>
        {(typing || text) && <div className="wk-fields">
          <Pick label="Category" set value={row.category || filter?.category || 'Personal'} onChange={category => setRow({ ...row, category })}>{!cats.some(c => c.id === 'Personal') && <option>Personal</option>}{cats.map(c => <option key={c.id}>{c.name}</option>)}</Pick>
          <Pick label="Priority" set={!!row.priority_level} value={row.priority_level || ''} onChange={p => setRow({ ...row, priority_level: p || null })}><option value="">Priority</option>{PRIORITY_LEVELS.map(p => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}</Pick>
          <Pick label="Energy it takes" set={!!row.effort} value={row.effort || ''} onChange={v => setRow({ ...row, effort: v || null })}><option value="">Energy it takes</option>{SIZES.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</Pick>
          <label className={`td-time ${time ? 'on' : ''}`}>At <input type="time" aria-label="Time of day" value={time} onChange={e => setRow({ ...row, time: e.target.value })} /></label>
          {time && <Pick label="Remind me" set={row.before != null} value={row.before ?? ''} onChange={v => setRow({ ...row, before: v === '' ? null : Number(v) })}><option value="">No reminder</option>{BEFORE.map(([n, say]) => <option key={n} value={n}>Remind me {say}</option>)}</Pick>}
          {typed && typed.date !== date && <p className="td-on">This goes on {T.dayName(typed.date, today)}’s list.</p>}
        </div>}
      </form>
      {went && <p className="wk-quiet td-went" role="status">{went}</p>}
      {problem && <p className="wk-error" role="alert">{problem}</p>}

      {filter && <div className="td-filter">
        <div role="group" aria-label="Category">{[{ id: '', name: 'All' }, ...cats].map(c => <button type="button" key={c.id} aria-pressed={(filter.category || '') === c.id} onClick={() => setFilter({ ...filter, category: c.id })}>{c.colour && colours && <i style={{ background: c.colour }} />}{c.name}</button>)}</div>
        <div role="group" aria-label="Priority">{[['', 'Any priority'], ...PRIORITY_LEVELS.map(p => [p, PRIORITY_LABELS[p]]), ['none', 'Not set']].map(([id, name]) => <button type="button" key={id} aria-pressed={(filter.priority || '') === id} onClick={() => setFilter({ ...filter, priority: id })}>{name}</button>)}</div>
        <button type="button" className="wk-link" onClick={() => setPanel({ kind: 'cats' })}>Categories and colours</button>
      </div>}

      {!ready ? <p className="wk-quiet td-say">{failed ? <>Your to-dos didn’t load. <button type="button" className="wk-link" onClick={load}>Try again</button></> : 'Loading…'}</p>
        : listed.length ? <>{wait.length > 0 && <div className="td-wait"><b>For today</b></div>}<div className="td-list">{listed.map(item)}</div></>
        : <p className="wk-quiet td-say">{filtering ? 'Nothing fits that filter.' : here.length && done.length === here.length ? 'All done. Well done.' : top ? 'Nothing else on the list.' : date < today ? 'Nothing on that day.' : 'Nothing here yet. Add something, or bring something in.'}</p>}

      {ready && wait.length > 0 && <div className="td-wait"><b>Can wait</b><span><button type="button" className="wk-link" onClick={() => shift(wait, T.shiftDay(today, 1))}>Move to tomorrow</button>
        {when ? <input type="date" autoFocus aria-label="Move them to this day" min={T.shiftDay(today, 1)} onChange={e => { const d = e.target.value; if (d.length === 10 && d > today && d < '2100') shift(wait, d) }} /> : <button type="button" className="wk-link" onClick={() => setWhen(true)}>Pick a day</button>}</span></div>}
      {ready && wait.length > 0 && <div className="td-list waiting">{wait.map(item)}</div>}
      {ready && up && date === today && putOff.length > 0 && <><div className="td-wait"><b>{putOff.length === 1 ? 'One thing you put off' : `${putOff.length} things you put off`}, if you fancy getting ahead</b><button type="button" className="wk-link" aria-expanded={showOff} onClick={() => setShowOff(!showOff)}>{showOff ? 'Hide' : 'Show'} {putOff.length === 1 ? 'it' : 'them'}</button></div>
        {showOff && <div className="td-list">{putOff.map(t => <article key={t.id}><div className="td-row"><span className="wk-name"><b>{t.text}</b><small>Moved to {T.dayName(t.date, today)}</small></span><button type="button" className="wk-link" onClick={() => shift([t], today)}>Do it today</button></div></article>)}</div>}</>}
      {moved && <p className="td-wait" role="status"><span>{moved.list.length === 1 ? moved.list[0].text : `${moved.list.length} to-dos`} moved to {T.dayName(moved.to, today)}.</span><button type="button" className="wk-link" onClick={unshift}>Undo</button></p>}

      {ready && <footer>
        {hidden.length > 0 && date >= today && <button type="button" className="wk-link" onClick={() => setShowDone(!showDone)}>{showDone ? 'Hide' : 'Show'} {hidden.length} {hidden.some(t => t.archived) ? 'done or moved' : 'done'}</button>}
        {todos.length > 0 && <button type="button" className="wk-link" aria-expanded={!!filter} onClick={() => setFilter(filter ? null : {})}>{filter ? 'Close filter' : 'Filter'}</button>}
        {here.some(t => !t.complete) && date >= today && <button type="button" className="wk-link" onClick={() => setPanel({ kind: 'block' })}>Time-block my day</button>}
      </footer>}

      {bring && createPortal(<div className="wk-side td-bring" onClick={() => setBring(null)}><aside className="wk" role="dialog" aria-label="Bring in" onClick={e => e.stopPropagation()}>
        <BringIn sources={bring.sources} name="my to-dos" where="this list" cats={spare.map(c => ({ id: c.name, name: c.name }))} onClose={() => setBring(null)} onDump={dump}
          onAdd={async item => { const made = await item.add(); setTodos(list => [...list, made]); return made }} onUndo={async (item, made) => { await item.undo(made); setTodos(list => list.filter(t => t.id !== made.id)) }} />
      </aside></div>, document.body)}
      {left && <TaskCarryoverModal tasks={left} today={today} onSettle={settle} onClose={() => setLeft(null)} />}
      {panel?.kind === 'cats' && <Categories cats={cats} used={todos.map(t => t.category)} rename={false} onSave={saveCats} onClose={() => setPanel(null)} />}
      {panel?.kind === 'timer' && <TimerWidget todo={panel.todo} onClose={() => { setPanel(null); load() }} />}
      {panel?.kind === 'block' && <TimeBlockModal session={session} todos={here.filter(t => !t.complete && t.duration_minutes > 0)} date={date} workingHours={prefs} onClose={() => setPanel(null)} onApply={blocked} />}
      {panel?.kind === 'send' && <SendToBusiness from="day" source={panel.todo} onSent={r => setTodos(list => list.map(t => (t.id === r.id ? { ...t, ...r } : t)))} onClose={() => setPanel(null)} />}
    </div>
  )
}
