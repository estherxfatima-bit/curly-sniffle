import '../weekly.css'
import '../finance.css'
import '../goals.css'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { useGoals } from '../hooks/useGoals'
import { useStored } from '../hooks/useStored'
import { areaOfGoal, categories } from '../lib/weekly'
import { dated, inQuarter, leftOver, milestonesOf, order, quarterNow, spanOf, starts, step, timeLeft, together } from '../lib/goals'
import GoalModal from '../components/goals/GoalModal'
import GoalOpen from '../components/goals/GoalOpen'
import PastTab from '../components/goals/PastTab'
import QuarterTab from '../components/goals/QuarterTab'
import SortLeft from '../components/goals/SortLeft'
import YearTab from '../components/goals/YearTab'

const TABS = [['quarter', 'This quarter'], ['year', 'The year'], ['past', 'Wins and past']]

export default function GoalsPage() {
  const { user } = useAuth(), api = useGoals(user.id), { data: all } = api, weekly = useStored(user.id, 'weekly-page'), kept = useStored(user.id, 'goals')
  const [params, setParams] = useSearchParams(), asked = params.get('find'), now = quarterNow()
  const [wanted, setWanted] = useState(asked) // kept, because the address is tidied once the thing is found
  const [seen, setSeen] = useState(asked)
  if (asked !== seen) { setSeen(asked); if (asked) setWanted(asked) }
  const [tab, setTab] = useState('quarter'), [picked, setPicked] = useState(null), [openId, setOpenId] = useState(null), [form, setForm] = useState(null), [sorting, setSorting] = useState(false)
  if (!all) return <div className="wk mo gl"><p className="wk-empty">{api.failed ? <>Your goals didn’t load. <button className="wk-link" onClick={api.refresh}>Try again</button></> : 'Loading…'}</p></div>

  // A link can lead to a goal, a milestone or one of its steps.
  const found = wanted && (id => all.goals.find(g => g.id === (all.milestones.find(m => m.id === id)?.goal_id || id)))(all.steps.find(s => s.id === wanted)?.milestone_id || wanted)
  const at = picked || (found ? { year: found.year, q: found.quarter === 'Year' ? now.q : found.quarter } : now), showing = !picked && found?.quarter === 'Year' && tab === 'quarter' ? 'year' : tab
  const open = all.goals.find(g => g.id === (openId || found?.id)), cats = categories(weekly.value?.[0]?.areas, []), catOf = g => cats.find(c => c.id === areaOfGoal(g)) || { name: g.category, colour: '#5b5047' }
  const forget = () => { setWanted(null); if (asked) setParams({}, { replace: true }) }
  const show = id => { setPicked(at); setTab(showing); forget(); setOpenId(id) }
  const go = x => { setPicked({ year: x.year, q: x.q }); setTab('quarter'); forget(); document.querySelector('.main-content')?.scrollTo(0, 0) }
  const move = by => { setPicked(showing === 'year' ? { ...at, year: at.year + by } : step(at, by)); setTab(showing); forget() }
  const add = (more = {}) => setForm({ defaults: { year: at.year, quarter: showing === 'year' ? 'Year' : at.q, ...more } })

  const isNow = order(at) === order(now), goals = inQuarter(all.goals, at), { done, total, pct } = together(goals, all)
  const next = goals.flatMap(g => milestonesOf(g, all.milestones)).filter(m => !m.complete && m.target_date).sort((a, b) => a.target_date.localeCompare(b.target_date))[0]
  const days = Math.ceil((starts(step(now, 1)) - new Date()) / 864e5), soon = days <= 14, sorted = kept.value?.[0]?.sorted || []
  const left = kept.value && (isNow || (soon && order(at) === order(now) + 1)) && goals.length ? leftOver(all, at, sorted) : []
  const settle = id => kept.save([{ ...kept.value?.[0], sorted: [...sorted, id] }]), yearSum = together(all.goals.filter(g => g.year === at.year && g.quarter !== 'Year'), all), title = showing === 'year' ? String(at.year) : `${spanOf(at.q)} ${at.year}`
  const yearly = all.goals.filter(g => g.year === at.year && g.quarter === 'Year' && !all.goals.some(p => p.id === g.parent_goal_id)).length, planned = all.goals.filter(g => g.year === at.year && g.quarter !== 'Year').length

  return (
    <div className="wk mo gl">
      <header className="wk-head mo-head">
        <div>
          {showing === 'past' ? <p className="mo-top">Everything so far</p> : <nav aria-label={showing === 'year' ? 'Years' : 'Quarters'}><button aria-label="Earlier" onClick={() => move(-1)}><ChevronLeft size={20} /></button><span>{title}</span><button aria-label="Later" onClick={() => move(1)}><ChevronRight size={20} /></button>{(showing === 'year' ? at.year !== now.year : !isNow) && <button className="wk-today" onClick={() => go(now)}>Go to now</button>}</nav>}
          <div>{showing === 'past' ? <><h1>{all.wins.length} win{all.wins.length === 1 ? '' : 's'}</h1><p>{all.milestones.filter(m => m.complete).length} milestones met</p></> : showing === 'year' && !yearly && yearSum.total > 0 ? <><h1>{yearSum.pct}%</h1><p>{yearSum.done} of {yearSum.total} milestones met</p></> : showing === 'year' ? <><h1>Your year</h1><p>{yearly ? `${yearly} thing${yearly === 1 ? '' : 's'} you’re working towards` : 'Nothing set yet'}</p></> : <><h1>{total ? `${pct}%` : goals.length || 'No goals'}</h1><p>{total ? `${done} of ${total} milestones met, ` : goals.length ? `goal${goals.length === 1 ? '' : 's'}, ` : ''}{timeLeft(at)}</p></>}</div>
        </div>
        <div className="mo-more">{showing === 'quarter' ? <>{total > 0 && <div className="gl-head" role="img" aria-label={`${done} of ${total} milestones met`}>{Array.from({ length: total }, (_, i) => <i key={i} className={i < done ? 'on' : ''} />)}</div>}{next && order(at) >= order(now) && <p>Next is “{next.title}”, by {dated(next.target_date)}.</p>}</> : showing === 'year' ? <p>{planned ? `${planned} goal${planned === 1 ? '' : 's'} across the quarters so far.` : 'No quarters planned yet.'}</p> : null}</div>
      </header>
      <div className="wk-bar-top mo-tabs"><div role="tablist" aria-label="Goals">{TABS.map(([id, name]) => <button key={id} role="tab" aria-selected={showing === id} aria-pressed={showing === id} onClick={() => { setPicked(id === 'quarter' ? now : at); setTab(id); forget() }}>{id === 'quarter' && showing === 'quarter' && !isNow ? spanOf(at.q, true) : name}</button>)}</div>{showing !== 'past' && <button className="wk-link" onClick={() => add()}>Add a goal</button>}</div>

      {showing === 'quarter' && <>
        {isNow && soon && <p className="wk-ask"><span>{spanOf(step(now, 1).q)} starts in {days} day{days === 1 ? '' : 's'}.</span><button className="btn btn-career" onClick={() => go(step(now, 1))}>See it</button></p>}
        {left.length > 0 && !(isNow && soon) && <p className="wk-ask"><span>{left.length === 1 ? 'One milestone' : `${left.length} milestones`} from {spanOf(step(at, -1).q)} {left.length === 1 ? 'isn’t' : 'aren’t'} finished.</span><button className="btn btn-career" onClick={() => setSorting(true)}>Sort {left.length === 1 ? 'it' : 'them'}</button></p>}
        <QuarterTab at={at} all={all} catOf={catOf} onOpen={show} onAdd={() => add()} tick={api.tick} /></>}
      {showing === 'year' && <YearTab year={at.year} all={all} catOf={catOf} onOpen={show} onAdd={add} change={api.change} go={go} />}
      {showing === 'past' && <PastTab all={all} go={go} goYear={y => { setPicked({ year: y, q: now.q }); setTab('year') }} add={api.add} remove={api.remove} />}

      {open && !form && <GoalOpen key={open.id} goal={open} all={all} cat={catOf(open)} userId={user.id} api={api} wanted={wanted} onEdit={g => setForm({ goal: g })} onOpen={show} onClose={() => { setPicked(at); setTab(showing); setOpenId(null); forget() }} />}
      {sorting && <SortLeft at={at} left={left} all={all} add={api.add} tick={api.tick} settle={settle} onClose={() => setSorting(false)} />}
      {form && <GoalModal goal={form.goal} defaults={form.defaults} goals={all.goals} onClose={() => setForm(null)} onSave={g => { api.put(g); setForm(null); setPicked({ year: g.year, q: g.quarter === 'Year' ? at.q : g.quarter }); setTab(g.quarter === 'Year' ? 'year' : 'quarter'); setOpenId(g.id) }} />}
    </div>
  )
}
