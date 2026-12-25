import { Link } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react'
import { findLink } from '../../lib/find'
import { goalProgress, goalsIn, iso, metIn, metLately, momentum, mondayOf, periodName, shiftPeriod } from '../../lib/partners'
import { Bar, Line } from './bits'
import Thread from './Thread'

function Row({ goal, person, them, on, onOpen }) {
  const p = goalProgress(goal, person), m = momentum(goal, p.pct)
  return (
    <button type="button" className="pt-goal" aria-pressed={on} data-find={goal.id} onClick={onOpen}>
      <b>{goal.primary_goal}</b><Bar pct={p.pct} them={them} />
      <span>{p.says}<em>{p.pct}%</em></span>{m.says && <span className={m.stuck ? 'pt-warn' : ''}>{m.says}</span>}
    </button>
  )
}

function Open({ goal, person, them, name, me, partner, messages, onSent, onStep, onOpen, onBack }) {
  const p = goalProgress(goal, person), m = momentum(goal, p.pct), list = person.milestones.filter(x => x.goal_id === goal.id), today = iso(new Date())
  const steps = list.flatMap(x => person.steps.filter(s => s.milestone_id === x.id))
  const nudge = (about, id) => (them ? { to: partner, name, about, link: findLink('/goals', id) } : null)
  const week = person.weekly.filter(t => t.goal_id === goal.id && t.week_start === iso(mondayOf(new Date())) && !t.archived)
  const due = x => x.target_date && !x.complete ? `${x.target_date < today ? 'was due' : 'by'} ${format(parseISO(x.target_date), 'd MMM')}` : x.completed_on ? `met ${format(parseISO(x.completed_on), 'd MMM')}` : null
  return (
    <aside className="card pt-open">
      <button type="button" className="pt-back" onClick={onBack}><ArrowLeft size={16} /> All goals</button>
      <h2>{goal.primary_goal}</h2>
      <p className="pt-name">{[them ? name : 'You', p.says, m.says].filter(Boolean).join('. ')}</p>
      <Bar pct={p.pct} them={them} />
      {goal.success_metrics && <p className="pt-quiet">Done when: {goal.success_metrics}</p>}
      {goal.minimum_action && <p className="pt-quiet">On a low day: {goal.minimum_action}</p>}
      {goal.tracking_type === 'theme'
        ? <div className="pt-under">{p.under.map(g => <Row key={g.id} goal={g} person={person} them={them} onOpen={() => onOpen(g)} />)}</div>
        : list.map(x => (
          <div key={x.id} className="pt-step">
            <Line id={x.id} strong done={x.complete} onTick={them ? null : () => onStep('milestones', x, goal)} note={[x.is_must_do && 'Must-do', due(x)].filter(Boolean).join(', ').replace(/^./, c => c.toUpperCase())} nudge={nudge(x.title, x.id)}>{x.title}</Line>
            {person.steps.filter(s => s.milestone_id === x.id).map(s => <Line key={s.id} id={s.id} done={s.complete} onTick={them ? null : () => onStep('milestone_tasks', s, goal)} nudge={nudge(s.text, s.id)}>{s.text}</Line>)}
          </div>
        ))}
      {!list.length && goal.tracking_type !== 'theme' && <p className="pt-quiet">{goal.tracking_type === 'metric' ? 'This one is tracked by number.' : 'No milestones yet.'}</p>}
      {week.length > 0 && <div className="pt-step"><p className="pt-name">Towards it this week</p>{week.map(t => <Line key={t.id} done={t.complete}>{t.specific_task}</Line>)}</div>}
      {!them && <p><Link className="pt-link" to={findLink('/goals', goal.id)}>Change it in Goals</Link></p>}
      <div className="pt-step"><p className="pt-name">Messages about this goal</p>
        <Thread me={me} partner={partner} name={name} messages={messages} onSent={onSent} goal={{ about: goal.primary_goal, ids: [goal.id, ...list.map(x => x.id), ...steps.map(s => s.id)], link: them ? findLink('/goals', goal.id) : `/partners/${me}?find=${goal.id}&at=%2Fgoals` }} /></div>
    </aside>
  )
}

export default function GoalsTab({ people, name, me, partner, period, setPeriod, goalId, setGoalId, messages, onSent, onStep }) {
  const them = people[1].goals.some(g => g.id === goalId) ? 1 : 0, goal = people[them].goals.find(g => g.id === goalId)
  const year = period.quarter === 'Year', go = p => { setPeriod(p); setGoalId(null) }
  return (
    <>
      <div className="pt-period">
        <button className="btn-icon" aria-label="Earlier" onClick={() => go(year ? { ...period, year: period.year - 1 } : shiftPeriod(period, -1))}><ChevronLeft size={18} /></button>
        <b>{periodName(period)}</b>
        <button className="btn-icon" aria-label="Later" onClick={() => go(year ? { ...period, year: period.year + 1 } : shiftPeriod(period, 1))}><ChevronRight size={18} /></button>
        <button type="button" className="pt-pill" aria-pressed={year} onClick={() => go(year ? { year: period.year, quarter: 'Q1' } : { year: period.year, quarter: 'Year' })}>Whole year</button>
      </div>
      <div className={`pt-goals ${goal ? 'open' : ''}`}>
        <section className="card"><div className="pt-two">{people.map((person, i) => {
          const list = goalsIn(person, period), m = metIn(person, period), late = metLately(person, list)
          return (
            <div key={person.id}>
              <p className="pt-name">{i ? name : 'You'}</p>
              <p className="pt-score small"><b>{m.total ? `${m.met} of ${m.total}` : list.length}</b><span>{m.total ? 'milestones met' : list.length === 1 ? 'goal' : 'goals'}</span></p>
              {m.late > 0 && <p className="pt-warn">{m.late} past the date</p>}
              {late.length > 0 && <p className="pt-quiet">Met lately: {late.slice(0, 2).map(x => x.title).join(', ')}</p>}
              {!list.length && <p className="pt-quiet">{i ? `${name} has no goals here yet.` : <>You have no goals here yet. <Link to="/goals">Add one</Link></>}</p>}
              {list.map(g => <Row key={g.id} goal={g} person={person} them={!!i} on={g.id === goalId} onOpen={() => setGoalId(g.id)} />)}
            </div>
          )
        })}</div></section>
        {goal ? <Open key={goal.id} goal={goal} person={people[them]} them={!!them} name={name} me={me} partner={partner} messages={messages} onSent={onSent} onStep={onStep} onOpen={g => setGoalId(g.id)} onBack={() => setGoalId(null)} />
          : <aside className="card pt-hint"><p className="pt-quiet">Press a goal to see its milestones, the steps inside them, and what you've said about it.</p></aside>}
      </div>
    </>
  )
}
