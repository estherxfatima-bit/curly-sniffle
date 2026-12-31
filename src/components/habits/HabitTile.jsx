import { useState, useRef, useEffect } from 'react'
import { Check, Edit2, Moon, MoreVertical, Trash2 } from 'lucide-react'
import { smallOf } from '../../lib/habitUtils'
import { HabitPicture } from '../shared/Drawn'

const days = n => `${n} day${n === 1 ? '' : 's'}`

// One habit: tap the circle and it's done. A low day has its own button, and counts the same.
export default function HabitTile({ habit, done, small, sim, count, week, low, busy, onTick, onEdit, onRest, onDelete }) {
  const [menu, setMenu] = useState(false), ref = useRef(null), weekly = habit.frequency_type === 'times_per_week', less = smallOf(habit), gentle = low && !done && !!less
  useEffect(() => {
    if (!menu) return
    const close = e => { if (!ref.current?.contains(e.target)) setMenu(false) }, esc = e => { if (e.key === 'Escape') setMenu(false) }
    document.addEventListener('mousedown', close); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc) }
  }, [menu])
  const says = weekly ? `${week} of ${habit.frequency_count || 1} this week` : [sim.streak ? `${sim.streak} day run` : count ? `Done ${count} time${count === 1 ? '' : 's'}` : 'Not started yet', sim.banked ? `${days(sim.banked)} off saved` : ''].filter(Boolean).join(', ')
  return (
    <article className={`hb-tile ${done ? 'done' : ''}`} ref={ref} data-find={habit.id}>
      <button type="button" className="hb-ring" aria-pressed={done} aria-label={`${gentle ? less : habit.name}: ${done ? 'done, tap to undo' : 'tap when it’s done'}`} disabled={busy} onClick={e => onTick(e, gentle)}><HabitPicture emoji={habit.emoji} size={52} />{done && <span><Check size={18} strokeWidth={3} /></span>}</button>
      <div><h3>{gentle ? less : habit.name}</h3>{gentle ? <small>Counts for {habit.name}</small> : says && <small>{says}</small>}</div>
      <p>{done ? <b>{small ? 'Done, the small one' : 'Done'}</b> : gentle ? <button type="button" className="hb-low" disabled={busy} aria-label={`I did all of ${habit.name}`} onClick={e => onTick(e, false)}>I did the whole thing</button> : less ? <button type="button" className="hb-low" disabled={busy} aria-label={`Low day, ${less} counts for ${habit.name}`} onClick={e => onTick(e, true)}>Low day: {less.charAt(0).toLowerCase() + less.slice(1)}</button> : null}</p>
      <button type="button" className="hb-more" aria-label={`Change ${habit.name}`} aria-expanded={menu} onClick={() => setMenu(v => !v)}><MoreVertical size={17} /></button>
      {menu && <div className="hb-menu" role="menu">
        <button type="button" role="menuitem" onClick={() => { setMenu(false); onEdit() }}><Edit2 size={15} />Edit</button>
        <button type="button" role="menuitem" onClick={() => { setMenu(false); onRest() }}><Moon size={15} />Rest it for now</button>
        <button type="button" role="menuitem" onClick={() => { setMenu(false); onDelete() }}><Trash2 size={15} />Delete</button>
      </div>}
    </article>
  )
}
