import { useState } from 'react'
import { Check, Copy, CalendarClock } from 'lucide-react'

const MENU_WIDTH = 190, MENU_HEIGHT = 110

// Right-click a task row or card for the quick actions Asana has: mark
// complete, duplicate, create a follow-up. Pass only the actions that make
// sense where it's used — Mark complete shows whenever onToggle is given.
export default function useTaskContextMenu(item, { onToggle, onDuplicate, onFollowUp } = {}) {
  const [at, setAt] = useState(null) // { x, y }, or null when closed

  const onContextMenu = e => {
    e.preventDefault()
    setAt({ x: Math.min(e.clientX, window.innerWidth - MENU_WIDTH), y: Math.min(e.clientY, window.innerHeight - MENU_HEIGHT) })
  }
  const close = () => setAt(null)
  const act = fn => { close(); fn(item) }

  const actions = [
    [onToggle, item.done ? 'Reopen' : 'Mark complete', Check],
    [onDuplicate, 'Duplicate task', Copy],
    [onFollowUp, 'Create follow-up task', CalendarClock],
  ].filter(([fn]) => fn)

  const menu = at && actions.length > 0 && (
    <>
      <div style={{ position: 'fixed', inset: 0, zIndex: 95 }} onClick={close} onContextMenu={e => { e.preventDefault(); close() }} />
      <div className="card" role="menu" aria-label={`Actions for ${item.title}`} style={{ position: 'fixed', left: at.x, top: at.y, zIndex: 96, padding: 6, minWidth: MENU_WIDTH, display: 'flex', flexDirection: 'column', gap: 2 }}>
        {actions.map(([fn, label, Icon]) => (
          <button key={label} role="menuitem" type="button" className="btn btn-ghost btn-xs" style={{ justifyContent: 'flex-start' }} onClick={() => act(fn)}><Icon size={13} /> {label}</button>
        ))}
      </div>
    </>
  )

  return { onContextMenu: actions.length > 0 ? onContextMenu : undefined, menu }
}
