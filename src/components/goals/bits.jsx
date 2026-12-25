import { Mark } from '../weekly/bits'
import { amount, dated, figures, milestonesOf, progressOf } from '../../lib/goals'
import { colourVars } from '../../lib/weekly'

export const Tag = ({ cat }) => <span className="gl-tag" style={colourVars(cat.colour)}>{cat.name}</span>

export function Figures({ goal, all }) {
  const [pct, made] = figures(goal, all)
  return <span className="gl-fig">{made && <span>{made}</span>}{pct && <b>{pct}</b>}</span>
}

// The percentage inside its circle.
export function Ring({ pct, cat, size = 74 }) {
  const w = size > 100 ? 11 : size > 60 ? 8 : 6, r = (size - w) / 2, round = 2 * Math.PI * r, part = Math.max(0, Math.min(100, pct)) / 100
  return (
    <svg className="gl-ring" style={{ ...(cat && colourVars(cat.colour)), width: size, height: size }} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${pct}%`}>
      <circle cx={size / 2} cy={size / 2} r={r} strokeWidth={w} />
      {part > 0 && <circle className="on" cx={size / 2} cy={size / 2} r={r} strokeWidth={w} strokeLinecap="round" strokeDasharray={`${round * part} ${round}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} />}
      <text x="50%" y="50%" dy=".35em" textAnchor="middle" fontSize={size * (size > 100 ? 0.27 : 0.25)}>{pct}%</text>
    </svg>
  )
}

// One block for each milestone, filled in as it's met.
export function Blocks({ goal, all, cat }) {
  const p = progressOf(goal, all)
  if (goal.tracking_type === 'metric') return <div className="gl-blocks" style={colourVars(cat.colour)} role="img" aria-label={amount(goal)}><i><b style={{ width: `${Math.min(100, p.pct)}%` }} /></i></div>
  const own = milestonesOf(goal, all.milestones)
  return <div className="gl-blocks" style={colourVars(cat.colour)} role="img" aria-label={`${p.done} of ${p.total} milestones met`}>{own.length ? [...own].sort((a, b) => b.complete - a.complete).map(m => <i key={m.id} className={m.complete ? 'on' : ''} />) : <i />}</div>
}

export const Step = ({ m, onTick, children, busy }) => (
  <div className="gl-step" data-find={m.id}>
    <button type="button" className="wk-tick" disabled={busy} aria-pressed={m.complete} aria-label={`${m.complete ? 'Not finished after all' : 'Done'}: ${m.title}`} onClick={() => onTick(m)}><Mark state={m.complete ? 'done' : ''} /></button>
    {children || <p>{m.title}{m.target_date && <small className={!m.complete && m.target_date < new Date().toLocaleDateString('en-CA') ? 'mo-danger' : ''}>{dated(m.target_date)}</small>}</p>}
  </div>
)
