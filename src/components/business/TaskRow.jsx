import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { Check, ExternalLink, CalendarPlus, Flame, Lock, Flag, Repeat, ListChecks } from 'lucide-react'
import { EFFORT, areaStyle, isPressing } from '../../lib/business'
import PriorityDot from '../shared/PriorityDot'
import DueLabel from './DueLabel'
import GiveTo from './GiveTo'

export default function TaskRow({ item, area, members, onToggle, onEdit, onPull, pulled, showArea, waitingOn = [], onPriority, brief, selected, onSelect, onGive }) {
  const [menu, setMenu] = useState(false)
  const canGive = onGive && !item.done && members.length > 1
  const owner = members.find(m => m.user_id === item.owner_id)?.display_name || 'No owner'
  const inToday = pulled?.today.includes(item.id)
  const inWeek = pulled?.week.includes(item.id)
  const subs = item.subtasks || []

  return (
    <div className="flex items-start gap-3 business-task">
      {onSelect && <input type="checkbox" checked={selected} onChange={() => onSelect(item.id)} aria-label={`Select ${item.title}`} style={{ marginTop: 5 }} />}
      <button
        className={`toggle-dot ${item.done ? 'done' : ''}`}
        style={{ marginTop: 1, padding: 0 }}
        onClick={() => onToggle(item)}
        aria-label={item.done ? `Reopen ${item.title}` : `Mark ${item.title} as done`}
      >
        {item.done && <Check size={11} color="#fff" strokeWidth={3} />}
      </button>
      {onPriority && !item.done && <div style={{ marginTop: 3, width: 26 }}><PriorityDot priority={item.priority_level} onChange={p => onPriority(item, p)} /></div>}
      <button className="business-task-main" onClick={() => onEdit(item)} style={{ minWidth: 0, background: 'none', textAlign: 'left', padding: 0 }}>
        <span style={{ display: 'block', fontSize: 15, lineHeight: 1.4, color: item.done ? 'var(--text-3)' : 'var(--text)', textDecoration: item.done ? 'line-through' : 'none' }}>
          {!showArea && isPressing(item) && <Flame size={12} color="var(--danger)" aria-label="Pressing" style={{ display: 'inline', marginRight: 5, verticalAlign: -1 }} />}
          {item.is_milestone && <Flag size={12} color={areaStyle(area).color} aria-label="Milestone" style={{ display: 'inline', marginRight: 5, verticalAlign: -1 }} />}
          {item.title}
        </span>
        {item.detail && !item.done && !brief && <span className="business-one-line">{item.detail}</span>}
        {!item.done && waitingOn.length > 0 && (
          <span style={{ display: 'block', fontSize: 12, color: 'var(--warning)', marginTop: 3 }}>
            <Lock size={11} style={{ display: 'inline', verticalAlign: -1 }} /> Waiting on: {waitingOn.map(w => w.title).join(', ')}
          </span>
        )}
        <span style={{ display: 'block', fontSize: 12, color: 'var(--text-3)', marginTop: 3 }}>
          {showArea && <><span style={{ color: areaStyle(area).color, fontWeight: 600 }}>{area?.name}</span> · </>}
          {!canGive && owner}{(item.collaborator_ids || []).map(id => members.find(m => m.user_id === id)?.display_name).filter(Boolean).map(n => ` + ${n}`)} {!item.done && <DueLabel item={item} plain={canGive} />}
          {item.asked_by && !item.done && <span style={{ color: 'var(--warning)' }}> · {owner} hasn't answered yet</span>}
          {item.stage === 'doing' && ' · doing'}{item.stage === 'waiting' && ' · waiting'}
          {subs.length > 0 && <> · <ListChecks size={11} style={{ display: 'inline', verticalAlign: -1 }} /> {subs.filter(s => s.complete).length}/{subs.length}</>}
          {item.effort && !item.done && !brief && ` · ${EFFORT[item.effort].label.toLowerCase()}`}
          {item.follow_up_date && !item.done && ` · follow up ${format(parseISO(item.follow_up_date), 'd MMM')}`}
          {item.repeats && <> · <Repeat size={10} style={{ display: 'inline', verticalAlign: -1 }} /> {item.repeats}</>}
          {(item.labels || []).map(l => <span key={l} className="business-label">{l}</span>)}
          {(inToday || inWeek) && <span style={{ color: 'var(--success)' }}> · in your {inToday ? 'day' : 'week'}</span>}
        </span>
      </button>
      {canGive && <GiveTo item={item} members={members} onGive={onGive} />}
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
