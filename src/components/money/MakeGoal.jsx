import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getCurrentQuarter } from '../../lib/constants'
import { useSave } from '../../hooks/useSave'

// Turns a debt or a pot into a goal that moves by itself.
export default function MakeGoal({ link, title, goals, add }) {
  const [asking, setAsking] = useState(false), [name, setName] = useState(title), [secret, setSecret] = useState(false), { busy, note, run } = useSave()
  const key = Object.keys(link)[0], has = goals.find(g => g[key] === link[key])
  if (has) return <p className="wk-quiet">This is a goal, and it moves by itself: {Math.round(has.metric_current)}% there. <Link to="/goals">See your goals</Link></p>
  if (!asking) return <button type="button" className="wk-link" onClick={() => setAsking(true)}>Make it a goal</button>
  return (
    <form className="mo-form" onSubmit={async e => { e.preventDefault(); await run(() => add('goals', { ...link, primary_goal: name.trim(), category: 'Financial', quarter: getCurrentQuarter(), year: new Date().getFullYear(), level: 'quarterly', tracking_type: 'metric', is_private: secret })) }}>
      <div className="mo-one"><div className="mo-field"><label htmlFor="mo-goal">What to call it</label><input id="mo-goal" value={name} maxLength={120} onChange={e => setName(e.target.value)} /><small>A partner sees this name and a percentage. They never see an amount.</small></div></div>
      <label className="mo-check"><input type="checkbox" checked={secret} onChange={e => setSecret(e.target.checked)} />Keep this goal to myself</label>{note}
      <footer><button className="btn btn-career" disabled={busy || !name.trim()}>Make it a goal</button><button type="button" className="wk-link" onClick={() => setAsking(false)}>Cancel</button></footer>
    </form>
  )
}
