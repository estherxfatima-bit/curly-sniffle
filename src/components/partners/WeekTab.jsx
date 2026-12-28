import { Link } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { findLink } from '../../lib/find'
import { paths } from '../../lib/business'
import { consistency, dayOf, iso, level, mondayOf, pace, plural } from '../../lib/partners'
import { Bar, Line } from './bits'

const Two = ({ children }) => <div className="pt-two">{children}</div>

export function Today({ people, name, partner, tick }) {
  return (
    <section className="card"><Two>{people.map((person, them) => {
      const d = dayOf(person, iso(new Date())), todos = d.todos.filter(t => !t.archived), habits = d.habits
      const planned = todos.length + habits.length, done = todos.filter(t => t.complete).length + habits.filter(h => h.done).length
      const nudge = (about, link) => (them ? { to: partner, name, about, link } : null)
      return (
        <div key={person.id}>
          <p className="pt-name">{them ? name : 'You'}</p>
          <p className="pt-score"><b>{planned ? `${done} of ${planned}` : 'Nothing yet'}</b>{planned > 0 && <span>today</span>}</p>
          <Bar pct={planned ? (done / planned) * 100 : 0} them={them} label={`${done} of ${planned} done today`} />
          {todos.filter(t => !t.complete).map(t => <Line key={t.id} id={t.id} onTick={them ? null : () => tick('daily_todos', t)} nudge={nudge(t.text, findLink('/', t.id))}>{t.text}</Line>)}
          {habits.filter(h => !h.done).map(h => <Line key={h.id} id={h.id} emoji={h.emoji} onTick={them ? null : () => tick('habit', h)} nudge={nudge(h.name, findLink('/habits', h.id))}>{h.name}</Line>)}
          {planned > 0 && done === planned && <p className="pt-quiet">Everything's done.</p>}
        </div>
      )
    })}</Two></section>
  )
}

const SAYS = ['Nothing planned', 'None done', 'Some done', 'All done']
export function Consistency({ people, name }) {
  return (
    <section className="card">
      <header className="pt-title"><h2>Keeping it up</h2></header>
      <Two>{people.map((person, them) => {
        const c = consistency(person), up = c.thisWeek != null && c.lastWeek != null ? c.thisWeek - c.lastWeek : null
        return (
          <div key={person.id}>
            <p className="pt-name">{them ? name : 'You'}</p>
            <p className="pt-score small"><b>{c.kept} of 7</b><span>days kept up</span></p>
            <div className={`pt-weeks ${them ? 'them' : ''}`}>{c.weeks.map((w, i) => <div key={i}>{w.map(d => <i key={d.day} data-level={level(d)} className={d.future ? 'future' : ''} title={d.future ? '' : `${format(parseISO(d.day), 'EEE d MMM')}: ${d.planned ? `${d.done} of ${d.planned}` : SAYS[0]}`} />)}</div>)}</div>
            <p className="pt-quiet">{c.thisWeek == null ? 'Nothing planned this week yet.' : `${c.thisWeek}% of this week's plans done${up == null ? '' : up > 0 ? `, up from ${c.lastWeek}%` : up < 0 ? `, down from ${c.lastWeek}%` : ', same as last week'}.`}</p>
          </div>
        )
      })}</Two>
      <p className="pt-key">{[3, 2, 1, 0].map(n => <span key={n}><i data-level={n} />{SAYS[n]}</span>)}</p>
    </section>
  )
}

export function Lists({ people, name, partner, tick }) {
  const week = iso(mondayOf(new Date()))
  return (
    <section className="card">
      <header className="pt-title"><h2>This week's lists</h2></header>
      <Two>{people.map((person, them) => {
        const list = person.weekly.filter(t => t.week_start === week && !t.archived).sort((a, b) => !!a.complete - !!b.complete), done = list.filter(t => t.complete).length
        return (
          <div key={person.id}>
            <p className="pt-name">{them ? name : 'You'}{list.length ? `, ${done} of ${list.length} done` : ''}</p>
            {!list.length && <p className="pt-quiet">{them ? `${name} hasn't made a list this week.` : <>You haven't made a list this week. <Link to="/weekly">Make one</Link></>}</p>}
            {list.map(t => <Line key={t.id} id={t.id} done={t.complete} note={t.notes} state={t.complete ? '' : { partly: 'Partly', not_done: 'Not done' }[t.outcome]} onTick={them ? null : () => tick('weekly_tasks', t)} nudge={them ? { to: partner, name, about: t.specific_task, taskId: t.id, link: findLink('/weekly', t.id) } : null}>{t.specific_task}</Line>)}
          </div>
        )
      })}</Two>
    </section>
  )
}

export function Budget({ budgets, name }) {
  if (!budgets) return null
  const one = (label, pct, them, none, gone = budgets.month) => (
    <div>
      <p className="pt-name">{label}</p>
      {pct == null ? <p className="pt-quiet">{none}</p> : <><p className="pt-score small"><b>{pct}%</b><span>used</span></p><Bar pct={pct} them={them} label={`${pct}% of the month's budget used`} /><p className={pace(pct, gone) === 'On track' ? 'pt-quiet' : 'pt-warn'}>{pace(pct, gone)}. {gone}% of the budget month has gone.</p></>}
    </div>
  )
  return (
    <section className="card">
      <header className="pt-title"><h2>Budgets this month</h2><Link className="pt-link" to="/finance">Open Finance</Link></header>
      <Two>
        {one('You', budgets.mine, false, 'You have no budget set for this month.')}
        {one(name, budgets.theirs, true, `${name} hasn't shared a budget, or hasn't set one.`, budgets.theirMonth)}
      </Two>
      <p className="pt-quiet pt-foot">{budgets.sharing ? `${name} sees your percentage, never the amounts.` : <>{name} can't see yours yet. <Link to="/settings#sharing">Share your percentage</Link></>}</p>
    </section>
  )
}

export function Rundown({ rundown, name }) {
  if (!rundown) return null
  return (
    <section className="card">
      <header className="pt-title"><h2>Business rundown</h2><Link className="pt-link" to="/business">Open Business</Link></header>
      <Two>{rundown.map((r, them) => (
        <div key={r.id}>
          <p className="pt-name">{them ? name : 'You'}, {r.open ? plural(r.open, 'task') : 'no tasks'} open{r.late > 0 && <b className="pt-warn">, {r.late} late</b>}</p>
          {r.next.map(i => <Link key={i.id} className="pt-next" to={paths.task(i)}><span>{i.title}</span><small>{format(parseISO(i.due_date), 'EEE d MMM')}</small></Link>)}
        </div>
      ))}</Two>
    </section>
  )
}
