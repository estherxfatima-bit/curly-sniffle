import { useState, useRef, useEffect } from 'react'
import { Edit2, MoreVertical, Snowflake, Trash2 } from 'lucide-react'
import { StreakFlame, HabitName } from '../shared/Drawn'
import { Mark } from '../weekly/bits'

// A habit tile matching the one on the Daily dashboard's Habits card
// (HabitName + Mark), plus the edit/delete this page needs that the
// dashboard's own tile doesn't.
export default function HabitTile({ habit, logged, frozen, streak, onToggle, onEdit, onDelete }) {
  const [menu, setMenu] = useState(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!menu) return
    const close = e => { if (ref.current && !ref.current.contains(e.target)) setMenu(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [menu])

  return (
    <div className="hb-tile" ref={ref} data-find={habit.id}>
      <button type="button" className="hb-toggle" aria-pressed={logged} onClick={onToggle} title={logged ? 'Mark as not done' : 'Mark as done'}>
        <HabitName habit={habit} size={34} />
        {(streak >= 3 || (frozen && !logged)) && (
          <small>
            {streak >= 3 && <><StreakFlame /> {streak}</>}
            {frozen && !logged && <Snowflake size={13} />}
          </small>
        )}
        <Mark state={logged ? 'done' : ''} />
      </button>
      <button type="button" className="hb-menu-btn btn-icon" aria-label={`Edit or delete ${habit.name}`} aria-expanded={menu} onClick={() => setMenu(v => !v)}>
        <MoreVertical size={14} />
      </button>
      {menu && (
        <div className="card hb-menu" role="menu">
          <button type="button" role="menuitem" className="btn btn-ghost btn-xs" style={{ justifyContent: 'flex-start' }} onClick={() => { setMenu(false); onEdit() }}><Edit2 size={12} /> Edit</button>
          <button type="button" role="menuitem" className="btn btn-ghost btn-xs" style={{ justifyContent: 'flex-start' }} onClick={() => { setMenu(false); onDelete() }}><Trash2 size={12} /> Delete</button>
        </div>
      )}
    </div>
  )
}
