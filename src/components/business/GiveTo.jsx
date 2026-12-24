import { useState } from 'react'
import { Check } from 'lucide-react'
import Face from './Face'

// Who's doing it, and the quickest way to change that. compact shows only the face.
export default function GiveTo({ item, members, onGive, compact }) {
  const [open, setOpen] = useState(false)
  const owner = members.find(m => m.user_id === item.owner_id)
  const pick = id => { setOpen(false); if (id !== item.owner_id) onGive(item, id) }
  return (
    <div className="business-give-box">
      <button className={`business-give ${owner ? '' : 'nobody'}`} title={compact ? owner?.display_name || 'Nobody yet' : undefined} aria-expanded={open} aria-label={`${item.title}: ${owner ? `${owner.display_name} is doing it. Change` : 'choose who does it'}`} onClick={() => setOpen(v => !v)}><Face person={owner} />{!compact && <span>{owner?.display_name || 'Give to'}</span>}</button>
      {open && <>
        <div style={{ position: 'fixed', inset: 0, zIndex: 89 }} onClick={() => setOpen(false)} />
        <div className="card business-give-menu" role="menu">
          {[...members, null].map(m => <button key={m?.user_id || 'none'} role="menuitem" onClick={() => pick(m?.user_id || null)}><Face person={m} size={22} />{m?.display_name || 'No owner'}{(m?.user_id || null) === (item.owner_id || null) && <Check size={13} style={{ marginLeft: 'auto' }} />}</button>)}
        </div>
      </>}
    </div>
  )
}
