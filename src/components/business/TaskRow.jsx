import { useState } from 'react'
import { Check, ExternalLink, CalendarPlus, Flame } from 'lucide-react'
import { AREA_BY_ID, isPressing } from '../../lib/business'
import DueLabel from './DueLabel'

export default function TaskRow({ item, members, onToggle, onEdit, onPull, pulled, showArea }) {
  const [menu, setMenu] = useState(false)
  const owner = members.find(m => m.user_id === item.owner_id)?.display_name || 'Both'
  const area = AREA_BY_ID[item.area]
  const inToday = pulled?.today.includes(item.id)
  const inWeek = pulled?.week.includes(item.id)

  return (
    <div className="flex items-start gap-3" style={{ padding: '9px 0', borderBottom: '1px solid var(--border)' }}>
      <button
        className={`toggle-dot ${item.done ? 'done' : ''}`}
        style={{ marginTop: 1, padding: 0 }}
        onClick={() => onToggle(item)}
        aria-label={item.done ? `Reopen ${item.title}` : `Mark ${item.title} as done`}
      >
        {item.done && <Check size={11} color="#fff" strokeWidth={3} />}
      </button>
      <button onClick={() => onEdit(item)} style={{ flex: 1, minWidth: 0, background: 'none', textAlign: 'left', padding: 0 }}>
        <span style={{ display: 'block', fontSize: 14, lineHeight: 1.4, color: item.done ? 'var(--text-3)' : 'var(--text)', textDecoration: item.done ? 'line-through' : 'none' }}>
          {!showArea && isPressing(item) && <Flame size={12} color="var(--danger)" aria-label="Pressing" style={{ display: 'inline', marginRight: 5, verticalAlign: -1 }} />}
          {item.title}
        </span>
        {item.detail && !item.done && <span style={{ display: 'block', fontSize: 12, color: 'var(--text-2)', lineHeight: 1.45, marginTop: 2 }}>{item.detail}</span>}
        <span style={{ display: 'block', fontSize: 11, color: 'var(--text-3)', marginTop: 3 }}>
          {showArea && <><span style={{ color: area.color, fontWeight: 600 }}>{area.label}</span> · </>}
          {owner} {!item.done && <DueLabel item={item} />}
          {(inToday || inWeek) && <span style={{ color: 'var(--success)' }}> · in your {inToday ? 'day' : 'week'}</span>}
        </span>
      </button>
      {item.url && (
        <a href={item.url} target="_blank" rel="noreferrer" className="btn-icon" aria-label={`Open link for ${item.title}`}><ExternalLink size={13} /></a>
      )}
      {onPull && !item.done && (
        <div style={{ position: 'relative' }}>
          <button className="btn-icon" title="Pull into my plan" aria-label={`Pull ${item.title} into my plan`} aria-expanded={menu} onClick={() => setMenu(v => !v)}>
            <CalendarPlus size={14} />
          </button>
          {menu && (
            <>
              <div style={{ position: 'fixed', inset: 0, zIndex: 89 }} onClick={() => setMenu(false)} />
              <div className="card" style={{ position: 'absolute', right: 0, top: '100%', zIndex: 90, padding: 6, minWidth: 150, display: 'flex', flexDirection: 'column', gap: 2 }}>
                {[['today', 'My day', inToday], ['week', 'My week', inWeek]].map(([to, label, isIn]) => (
                  <button key={to} className="btn btn-ghost btn-xs" style={{ justifyContent: 'flex-start' }} disabled={isIn} onClick={() => { setMenu(false); onPull(item, to) }}>
                    {isIn ? <Check size={11} /> : null} {isIn ? `In ${label.toLowerCase()}` : label}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
