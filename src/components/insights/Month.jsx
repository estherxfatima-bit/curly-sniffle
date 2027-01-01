import { useState } from 'react'
import { format } from 'date-fns'
import { Link } from 'react-router-dom'
import { useSave } from '../../hooks/useSave'
import { addTasks } from '../../lib/weekly'
import { iso, mondayOf } from '../../lib/partners'
import { pounds } from '../../lib/money'
import { MEASURES, goalCard, habitCard, lastSix, moneyCard, moodCard, patterns, times, todoCard } from '../../lib/insights'
import { MoodPicture } from '../shared/Drawn'
import Bars from './Bars'

// One line that goes on this week's list, so acting on a card takes a few seconds.
function Plan({ userId, plan }) {
  const [open, setOpen] = useState(false), [text, setText] = useState(''), [added, setAdded] = useState(''), { busy, note, run } = useSave()
  const save = e => {
    e.preventDefault()
    const say = text.trim()
    if (say) run(async () => {
      try { await addTasks(userId, iso(mondayOf(new Date())), [{ specific_task: say, area: plan.area, ...(plan.goal && { goal_id: plan.goal.id }) }]) } catch { throw new Error('That didn’t save. Check your connection and try again.') }
      setAdded(say); setOpen(false); setText('')
    })
  }
  if (added) return <p className="in-added" role="status">“{added}” is on this week’s list. <Link to="/weekly">See it</Link></p>
  if (!open) return <button type="button" className="btn btn-career in-go" onClick={() => setOpen(true)}>{plan.say}</button>
  return (
    <form className="in-plan" onSubmit={save}>
      <label htmlFor={`in-${plan.say}`}>{plan.goal ? <>One small step for “{plan.goal.primary_goal}”</> : 'What would you like to do this week?'}</label>
      <div><input id={`in-${plan.say}`} autoFocus value={text} maxLength={200} onChange={e => setText(e.target.value)} /><button className="btn btn-career" disabled={busy || !text.trim()}>Add</button><button type="button" className="wk-link" onClick={() => setOpen(false)}>Cancel</button></div>
      {note}
    </form>
  )
}

const Row = ({ name, pct, value, over, label }) => <div className={`in-row ${over ? 'over' : ''}`} aria-label={label}><span>{name}</span><u><i style={{ width: `${Math.min(100, pct)}%` }} /></u><b>{value}</b></div>

function Card({ n, unit, side, says, why, children, act }) {
  return (
    <article className="in-card">
      <header><p><b>{n}</b> {unit}</p>{side}</header>
      {says && <h2>{says}</h2>}
      {children}
      {why && <p className="in-why">{why}</p>}
      {act}
    </article>
  )
}

export default function Month({ userId, d, month, now }) {
  const keys = lastSix(month), bars = (id, what, money) => { const values = keys.map(k => (money ? (n => (n ? Math.round(n) : null))(moneyCard(d, k, now).raw) : MEASURES[id](d, k))); return values.some(v => v) ? <Bars keys={keys} values={values} at={month} what={what} money={money} /> : null }
  const todo = todoCard(d, month), habit = habitCard(d, month, now), money = moneyCard(d, month, now), goal = goalCard(d, month, now), mood = moodCard(d, month), found = patterns(d, month)
  const most = Math.max(1, ...todo.rows.map(r => r[1])), lots = habit.not.length > 9
  return (
    <>
      <div className="in-grid">
        <Card {...todo} side={bars('todos', 'To-dos done')} act={todo.plan && <Plan userId={userId} plan={todo.plan} />}>
          {todo.rows.length > 1 && <div>{todo.rows.slice(0, 5).map(([name, n]) => <Row key={name} name={name} pct={(n / most) * 100} value={n} label={`${name}: ${n}`} />)}</div>}
        </Card>

        <Card {...habit} side={bars('habits', 'Habit ticks')} act={habit.focus && <Link className="btn btn-career in-go" to="/habits?focus=1">Choose your focus</Link>}>
          {(habit.ticked.length > 0 || habit.not.length > 0) && <div className={habit.ticked.length && habit.not.length ? 'in-two' : ''}>
            {habit.ticked.length > 0 && <div><h3>Ticked</h3><ul>{habit.ticked.slice(0, 6).map(h => <li key={h.id}>{h.name}, {times(h.n)}</li>)}{habit.ticked.length > 6 && <li>and {habit.ticked.length - 6} more</li>}</ul></div>}
            {habit.not.length > 0 && <div><h3>Not ticked</h3><p>{habit.not.slice(0, lots ? 8 : 9).map(h => h.name).join(', ')}{lots && `, and ${habit.not.length - 8} more`}</p></div>}
          </div>}
          {!habit.ticked.length && !habit.not.length && <p className="wk-quiet">No habits yet. <Link to="/habits">Add one</Link></p>}
        </Card>

        <Card {...money} side={bars('money', d.money.week ? 'Spent a week' : 'Spent each month', true)} act={money.budget && <Link className="btn btn-career in-go" to="/finance?tab=month">{money.budget}</Link>}>
          {money.note && <p className="in-of">{money.note}</p>}
          {money.rows.length > 0 && <div>{money.rows.map(r => <Row key={r.name} name={r.name} over={r.over} pct={(r.spent / (r.limit || money.raw || 1)) * 100} value={r.limit ? `${pounds(r.spent)} of ${pounds(r.limit)}` : pounds(r.spent)} label={`${r.name}: ${pounds(r.spent)}${r.limit ? ` of ${pounds(r.limit)}` : ''}${r.over ? ', over' : ''}`} />)}</div>}
          {!money.rows.length && <p className="wk-quiet">No spending logged for this month.</p>}
        </Card>

        <Card {...goal} n={goal.of ? `${goal.n} of ${goal.of}` : 0} unit={goal.of ? goal.unit : 'goals set'} side={bars('goals', 'Goals that moved')} act={goal.plan && <Plan userId={userId} plan={goal.plan} />}>
          {goal.rows.length > 0 ? <ul className="in-goals">{goal.rows.slice(0, 5).map(r => <li key={r.id} className={r.moved || r.finished ? 'on' : ''}><i /><span>{r.name}</span><small>{r.finished ? 'Finished' : r.steps ? `${r.steps} done` : r.moved ? 'Updated' : 'Nothing'}</small></li>)}</ul> : <p className="wk-quiet">No goals for this quarter. <Link to="/goals">Set one</Link></p>}
        </Card>
      </div>

      <article className="in-card in-feel">
        <div>
          <header><p><b>{mood.n}</b> {mood.unit}</p>{bars('moods', 'Days a mood was logged')}</header>
          {mood.says && <h2>{mood.says}</h2>}
          <ul className="in-found">{found.map(p => { const ready = p.have >= p.need; return (
            <li key={p.id}><div style={{ '--p': `${Math.min(100, (p.have / p.need) * 100)}%` }} role="img" aria-label={`${Math.min(p.have, p.need)} of ${p.need}`}><span>{ready ? '✓' : `${p.have}/${p.need}`}</span></div>
              <p><b>{p.title}</b>{ready ? p.says : p.unit ? `It needs ${p.need - p.have} more ${p.unit}.` : `${p.need - p.have} more mood day${p.need - p.have === 1 ? '' : 's'} and it can tell you.`}</p></li>) })}</ul>
        </div>
        <div className="in-cal">{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((x, i) => <b key={i} aria-hidden="true">{x}</b>)}
          {Array.from({ length: mood.blank }, (_, i) => <span key={`b${i}`} className="none" />)}
          {Array.from({ length: mood.days }, (_, i) => i + 1).map(n => <span key={n} title={format(new Date(+month.slice(0, 4), +month.slice(5) - 1, n), 'd MMMM')}>{mood.by[n] ? <MoodPicture score={mood.by[n]} width={26} /> : n}</span>)}</div>
      </article>
    </>
  )
}
