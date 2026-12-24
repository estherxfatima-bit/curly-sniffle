import { useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'

// Who's doing it, and the quickest way to change that.
export default function GiveTo({ item, members, onGive }) {
  const [open, setOpen] = useState(false)
  const owner = members.find(m => m.user_id === item.owner_id)
  const pick = id => { setOpen(false); if (id !== item.owner_id) onGive(item, id) }
  return (
    <div className="business-give-box">
      <button className={`business-give ${owner ? '' : 'nobody'}`} aria-expanded={open} aria-label={`${item.title}: ${owner ? `${owner.display_name} is doing it. Change` : 'choose who does it'}`} onClick={() => setOpen(v => !v)}>{owner?.display_name || 'Give to'}<ChevronDown size={12} /></button>
      {open && <>
        <div style={{ position: 'fixed', inset: 0, zIndex: 89 }} onClick={() => setOpen(false)} />
        <div className="card business-give-menu" role="menu">
          {[...members.map(m => [m.user_id, m.display_name]), [null, 'No owner']].map(([id, name]) => <button key={id || 'none'} role="menuitem" onClick={() => pick(id)}><span>{id === (item.owner_id || null) && <Check size={13} />}</span>{name}</button>)}
        </div>
      </>}
    </div>
  )
}
