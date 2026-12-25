import { DAYS, OFTEN, asPlan, oftenOf, plannedDays } from '../../lib/weekly'
import { PRIORITY_LABELS, PRIORITY_LEVELS } from '../../lib/constants'

const Pick = ({ label, value, onChange, children, set }) => <label className={`wk-pick ${set ? 'on' : ''}`}><span className="wk-sr">{label}</span><select value={value} onChange={e => onChange(e.target.value)}>{children}</select></label>

// Category, how often, which days, priority and goal. The add box and an open
// task use the same ones. onChange gets just what changed.
export default function Fields({ value, onChange, cats, goals }) {
  const often = value.picking ? 'Days' : oftenOf(value), days = plannedDays(value)
  const pickOften = o => onChange(o === 'Days' ? { frequency: 'One-off', picking: true } : { frequency: o, picking: false, day_of_week: null, plan_days: null })
  const flip = d => onChange({ ...asPlan(days.includes(d) ? days.filter(x => x !== d) : [...days, d]), picking: true })
  return (
    <div className="wk-fields">
      <Pick label="Category" set value={value.area} onChange={area => onChange({ area })}>{cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</Pick>
      <Pick label="How often" set={often !== 'One-off'} value={often} onChange={pickOften}>{OFTEN.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</Pick>
      <Pick label="Priority" set={!!value.priority_level} value={value.priority_level || ''} onChange={p => onChange({ priority_level: p || null })}><option value="">Priority</option>{PRIORITY_LEVELS.map(p => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}</Pick>
      {goals.length > 0 && <Pick label="Goal" set={!!value.goal_id} value={value.goal_id || ''} onChange={g => onChange({ goal_id: g || null })}><option value="">Goal</option>{goals.map(g => <option key={g.id} value={g.id}>{g.primary_goal}</option>)}</Pick>}
      {often === 'Days' && <div className="wk-pickdays" role="group" aria-label="Which days">{DAYS.map((d, i) => <button type="button" key={d} aria-label={d} aria-pressed={days.includes(i)} onClick={() => flip(i)}>{d.slice(0, 3)}</button>)}</div>}
    </div>
  )
}
