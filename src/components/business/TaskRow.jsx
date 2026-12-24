import { useState } from 'react'
import { Check, ExternalLink, CalendarPlus } from 'lucide-react'
import { AREA_BY_ID } from '../../lib/business'
import DueLabel from './DueLabel'

export default function TaskRow({ item, members, onToggle, onEdit, onToday, showArea }) {
  const [added, setAdded] = useState(false)
  const owner = members.find(m => m.user_id === item.owner_id)?.display_name || 'Both'
  const area = AREA_BY_ID[item.area]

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
        <span style={{ display: 'block', fontSize: 14, lineHeight: 1.4, color: item.done ? 'var(--text-3)' : 'var(--text)', textDecoration: item.done ? 'line-through' : 'none' }}>{item.title}</span>
        {item.detail && !item.done && <span style={{ display: 'block', fontSize: 12, color: 'var(--text-2)', lineHeight: 1.45, marginTop: 2 }}>{item.detail}</span>}
        <span style={{ display: 'block', fontSize: 11, color: 'var(--text-3)', marginTop: 3 }}>
          {showArea && <><span style={{ color: area.color, fontWeight: 600 }}>{area.label}</span> · </>}
          {owner} {!item.done && <DueLabel item={item} />}
        </span>
      </button>
      {item.url && (
        <a href={item.url} target="_blank" rel="noreferrer" className="btn-icon" aria-label={`Open link for ${item.title}`}><ExternalLink size={13} /></a>
      )}
      {onToday && !item.done && (
        <button className="btn-icon" disabled={added} title={added ? "In today's to-dos" : "Add to my to-dos today"} aria-label={added ? "In today's to-dos" : `Add ${item.title} to my to-dos today`}
          onClick={async () => { if (await onToday(item)) setAdded(true) }}>
          {added ? <Check size={13} color="var(--success)" /> : <CalendarPlus size={13} />}
        </button>
      )}
    </div>
  )
}
