import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { Check, ExternalLink, CalendarPlus, Flame, Lock, Flag, Repeat, ListChecks } from 'lucide-react'
import { EFFORT, areaStyle, isPressing } from '../../lib/business'
import { PRIORITY_LABELS, PRIORITY_COLORS } from '../../lib/constants'
import useTaskContextMenu from '../../hooks/useTaskContextMenu'
import PriorityDot from '../shared/PriorityDot'
import DueLabel from './DueLabel'
import Face from './Face'
import GiveTo from './GiveTo'

// One task: a table row in the task list, or a shorter line (brief) in a widget.
export default function TaskRow({ item, area, members, onToggle, onEdit, onPull, pulled, showArea, waitingOn = [], onPriority, brief, selected, onSelect, onGive, project, colour, onDuplicate, onFollowUp }) {
  const [menu, setMenu] = useState(false)
  const { onContextMenu, menu: contextMenu } = useTaskContextMenu(item, { onToggle, onDuplicate, onFollowUp })
  const owner = members.find(m => m.user_id === item.owner_id)
  const others = (item.collaborator_ids || []).map(id => members.find(m => m.user_id === id)).filter(Boolean)
  const inToday = pulled?.today.includes(item.id), inWeek = pulled?.week.includes(item.id)
  const subs = item.subtasks || [], tags = item.labels || []
  const small = { display: 'inline', verticalAlign: -1 }
  const work = project && <span className="business-place"><i style={{ background: colour }} />{project.name}</span>
  const place = showArea && <span className="business-place"><i style={{ background: areaStyle(area).swatch }} />{area?.name}</span>

  // Only what someone would need to know before opening it.
  const facts = [
    !item.done && waitingOn.length > 0 && <span style={{ color: 'var(--warning)' }}><Lock size={11} style={small} /> Waiting on: {waitingOn.map(w => w.title).join(', ')}</span>,
    item.asked_by && !item.done && <span style={{ color: 'var(--warning)' }}>{owner?.display_name || 'Nobody'} hasn't answered yet</span>,
    brief && place, work,
    item.stage === 'doing' && 'Doing', item.stage === 'waiting' && 'Waiting',
    subs.length > 0 && <><ListChecks size={11} style={small} /> {subs.filter(s => s.complete).length}/{subs.length}</>,
    item.effort && !item.done && !brief && EFFORT[item.effort].label,
    item.follow_up_date && !item.done && `Follow up ${format(parseISO(item.follow_up_date), 'd MMM')}`,
    item.repeats && <><Repeat size={10} style={small} /> {item.repeats}</>,
    !brief && tags.length > 0 && <span className="business-tags-under">{tags.map(l => <span key={l} className="business-label">{l}</span>)}</span>,
    (inToday || inWeek) && <span style={{ color: 'var(--success)' }}>In your {inToday ? 'day' : 'week'}</span>,
  ].filter(Boolean)

  return (
    <div className={`business-task ${brief ? 'brief' : ''}`} onContextMenu={onContextMenu}>
      {contextMenu}
      <div className="business-task-tick">
        {onSelect && <input type="checkbox" checked={selected} onChange={() => onSelect(item.id)} aria-label={`Select ${item.title}`} />}
        <button className={`toggle-dot ${item.done ? 'done' : ''}`} onClick={() => onToggle(item)} aria-label={item.done ? `Reopen ${item.title}` : `Mark ${item.title} as done`}>
          <Check size={11} color={item.done ? '#fff' : 'currentColor'} strokeWidth={3} />
        </button>
      </div>
      <button className="business-task-main" onClick={() => onEdit(item)}>
        <span className={item.done ? 'done' : ''}>
          {!showArea && isPressing(item) && <Flame size={12} color="var(--danger)" aria-label="Pressing" style={{ ...small, marginRight: 5 }} />}
          {item.is_milestone && <Flag size={12} color={areaStyle(area).color} aria-label="Milestone" style={{ ...small, marginRight: 5 }} />}
          {item.title}
        </span>
        {facts.length > 0 && <small>{facts.map((f, i) => <span key={i}>{f}</span>)}</small>}
      </button>
      <div className="business-task-who">
        {onGive && !item.done && members.length > 1 ? <GiveTo item={item} members={members} onGive={onGive} compact={brief} />
          : (members.length > 1 || !brief) && <span className="business-give still"><Face person={owner} />{!brief && <span>{owner?.display_name || 'No owner'}</span>}</span>}
        {others.map(m => <span key={m.user_id} title={`With ${m.display_name}`}><Face person={m} size={20} /></span>)}
      </div>
      <div className="business-task-due">{!item.done && <DueLabel item={item} short />}</div>
      {!brief && <>
        <div className="business-task-priority">
          {onPriority && !item.done ? <PriorityDot priority={item.priority_level} onChange={p => onPriority(item, p)} /> : null}
          {item.priority_level && <span className="business-tag" style={{ '--c': PRIORITY_COLORS[item.priority_level] }}>{PRIORITY_LABELS[item.priority_level]}</span>}
        </div>
        <div className="business-task-tags">{place}{tags.map(l => <span key={l} className="business-label">{l}</span>)}</div>
      </>}
      {(item.url || (onPull && !item.done)) && <div className="business-task-tools">
        {item.url && <a href={item.url} target="_blank" rel="noreferrer" className="btn-icon" aria-label={`Open link for ${item.title}`}><ExternalLink size={13} /></a>}
        {onPull && !item.done && (
          <div style={{ position: 'relative' }}>
            <button className="btn-icon" title="Pull into my plan" aria-label={`Pull ${item.title} into my plan`} aria-expanded={menu} onClick={() => setMenu(v => !v)}><CalendarPlus size={14} /></button>
            {menu && <>
              <div style={{ position: 'fixed', inset: 0, zIndex: 89 }} onClick={() => setMenu(false)} />
              <div className="card" style={{ position: 'absolute', right: 0, top: '100%', zIndex: 90, padding: 6, minWidth: 150, display: 'flex', flexDirection: 'column', gap: 2 }}>
                {[['today', 'My day', inToday], ['week', 'My week', inWeek]].map(([to, label, isIn]) => (
                  <button key={to} className="btn btn-ghost btn-xs" style={{ justifyContent: 'flex-start' }} disabled={isIn} onClick={() => { setMenu(false); onPull(item, to) }}>
                    {isIn ? <Check size={11} /> : null} {isIn ? `In ${label.toLowerCase()}` : label}
                  </button>
                ))}
              </div>
            </>}
          </div>
        )}
      </div>}
    </div>
  )
}
