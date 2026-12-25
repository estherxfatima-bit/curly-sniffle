import { colourVars, stateOf } from '../../lib/weekly'

const SAYS = { done: 'Done', partly: 'Partly done', not_done: 'Not done', '': 'Not done yet' }

// A circle: empty, ticked, half filled or crossed.
export function Mark({ state = '', small }) {
  return (
    <svg className={`wk-mark ${state} ${small ? 'small' : ''}`} viewBox="0 0 26 26" role="img" aria-label={SAYS[state]}>
      <circle cx="13" cy="13" r="11" />
      {state === 'done' && <path d="M8 13.5l3.4 3.4L18 9.8" />}
      {state === 'partly' && <path className="half" d="M13 2a11 11 0 0 1 0 22z" />}
      {state === 'not_done' && <path d="M9 9l8 8M17 9l-8 8" />}
    </svg>
  )
}

export const Tick = ({ task, onTick }) => (
  <button type="button" className="wk-tick" aria-pressed={!!task.complete} aria-label={`${task.complete ? 'Not finished after all' : 'Done'}: ${task.specific_task}`} onClick={e => { e.stopPropagation(); onTick(task) }}><Mark state={stateOf(task)} /></button>
)

export const Pill = ({ cat, colours }) => <span className={`wk-pill ${colours ? 'colour' : ''}`} style={colours ? colourVars(cat.colour) : undefined}>{cat.name}</span>
const SAID = { urgent: 'Urgent', high: 'High priority', medium: 'Medium priority', low: 'Low priority' }
export const High = ({ task }) => (SAID[task.priority_level] ? <span className={`wk-high ${task.priority_level}`}>{SAID[task.priority_level]}</span> : null)
