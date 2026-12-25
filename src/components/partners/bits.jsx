import { Check } from 'lucide-react'
import Nudge from '../shared/Nudge'
import { HabitPicture } from '../shared/Drawn'

// One thing on someone's list. Yours can be ticked, theirs can be nudged.
export function Line({ id, done, onTick, emoji, note, state, nudge, strong, children }) {
  return (
    <div className={`pt-line ${done ? 'done' : ''} ${strong ? 'strong' : ''}`} data-find={id}>
      {onTick
        ? <button type="button" className="pt-dot" aria-pressed={!!done} aria-label={`${done ? 'Not done' : 'Done'}: ${children}`} onClick={onTick}>{done && <Check size={13} strokeWidth={3} />}</button>
        : <span className="pt-dot" role="img" aria-label={done ? 'Done' : 'Not done yet'}>{done && <Check size={13} strokeWidth={3} />}</span>}
      {emoji && <HabitPicture emoji={emoji} size={24} />}
      <p><span>{children}</span>{(note || state) && <small>{state && <b>{state}. </b>}{note}</small>}</p>
      {nudge && !done && <Nudge {...nudge} />}
    </div>
  )
}

export const Bar = ({ pct, them, label }) => <div className={`pt-bar ${them ? 'them' : ''}`} role="img" aria-label={label || `${pct}%`}><i style={{ width: `${Math.min(100, Math.max(0, pct || 0))}%` }} /></div>
