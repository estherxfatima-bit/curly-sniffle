import { useState } from 'react'
import { Link } from 'react-router-dom'
import { quarterNow, spanOf, starts, step } from '../../lib/goals'
import { useSave } from '../../hooks/useSave'

// Turns a debt or a pot into a goal that moves by itself.
export default function MakeGoal({ link, title, goals, add }) {
  const now = quarterNow(), next = step(now, 1), whens = [now, next, { year: next.year, q: 'Year' }], [when, setWhen] = useState(starts(next) - new Date() < 14 * 864e5 ? 1 : 0)
  const [asking, setAsking] = useState(false), [name, setName] = useState(title), [secret, setSecret] = useState(false), { busy, note, run } = useSave()
  const key = Object.keys(link)[0], has = goals.find(g => g[key] === link[key])
  if (has) return <p className="wk-quiet">This is a goal, and it moves by itself: {Math.round(has.metric_current)}% there. <Link to={`/goals?find=${has.id}`}>See the goal</Link></p>
  if (!asking) return <button type="button" className="wk-link" onClick={() => setAsking(true)}>Make it a goal</button>
  return (
    <form className="mo-form" onSubmit={async e => { e.preventDefault(); await run(() => add('goals', { ...link, primary_goal: name.trim(), category: 'Financial', quarter: whens[when].q, year: whens[when].year, level: whens[when].q === 'Year' ? 'yearly' : 'quarterly', tracking_type: 'metric', is_private: secret })) }}>
      <div className="mo-one"><div className="mo-field"><label htmlFor="mo-goal">What to call it</label><input id="mo-goal" value={name} maxLength={120} onChange={e => setName(e.target.value)} /><small>A partner sees this name and a percentage. They never see an amount.</small></div><div className="mo-field"><label htmlFor="mo-when">For</label><select id="mo-when" value={when} onChange={e => setWhen(Number(e.target.value))}>{whens.map((w, i) => <option key={i} value={i}>{w.q === 'Year' ? `All of ${w.year}` : `${spanOf(w.q)} ${w.year}`}</option>)}</select><small>Already have a goal for this? Change it on the <Link to="/goals">Goals</Link> page and pick this under “What tracks it?”</small></div></div>
      <label className="mo-check"><input type="checkbox" checked={secret} onChange={e => setSecret(e.target.checked)} />Keep this goal to myself</label>{note}
      <footer><button className="btn btn-career" disabled={busy || !name.trim()}>Make it a goal</button><button type="button" className="wk-link" onClick={() => setAsking(false)}>Cancel</button></footer>
    </form>
  )
}
