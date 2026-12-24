import { DndContext, PointerSensor, TouchSensor, KeyboardSensor, useSensor, useSensors, useDraggable, useDroppable, pointerWithin, rectIntersection } from '@dnd-kit/core'
import { Lock, Flag, GripVertical, Plus } from 'lucide-react'
import { areaStyle } from '../../lib/business'
import { PRIORITY_COLORS, PRIORITY_LABELS } from '../../lib/constants'
import DueLabel from './DueLabel'

const DONE_SHOWN = 8
// Whichever column the pointer is over; keyboard dragging falls back to overlap.
const collide = args => { const hit = pointerWithin(args); return hit.length ? hit : rectIntersection(args) }

// Columns are whatever the tasks are grouped by; dropping a card changes that field.
export default function Board({ groups, areaOf, members, waitingOn, showArea, byStage, areaId, onEdit, onAdd, onMove }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  )
  const groupOf = id => groups.find(g => g.tasks.some(t => t.id === id))

  function moveTo(task, key) {
    const target = groups.find(g => g.key === key)
    if (target && target.key !== groupOf(task.id)?.key) onMove(task, target.patch)
  }

  return (
    <DndContext sensors={sensors} collisionDetection={collide} onDragEnd={({ active, over }) => {
      const task = groupOf(active.id)?.tasks.find(t => t.id === active.id)
      if (task && over) moveTo(task, over.id)
    }}>
      <div className="kanban-board" style={{ alignItems: 'flex-start' }}>
        {groups.map(g => {
          const open = g.tasks.filter(t => !t.done), done = g.tasks.filter(t => t.done)
          return (
            <Column key={g.key} group={g} count={byStage && g.key === 'done' ? done.length : open.length} onAdd={() => onAdd({ area_id: areaId, ...g.patch })}>
              {[...open, ...done.slice(0, DONE_SHOWN)].map(t => (
                <Card key={t.id} item={t} area={areaOf(t)} waiting={waitingOn(t)} showArea={showArea} groups={groups} groupKey={g.key}
                  owner={members.find(m => m.user_id === t.owner_id)?.display_name || 'Everyone'} onEdit={onEdit} onMove={moveTo} />
              ))}
              {done.length > DONE_SHOWN && <p style={{ fontSize: 12 }}>and {done.length - DONE_SHOWN} more done</p>}
            </Column>
          )
        })}
      </div>
    </DndContext>
  )
}

function Column({ group, count, onAdd, children }) {
  const { setNodeRef, isOver } = useDroppable({ id: group.key })
  return (
    <div ref={setNodeRef} className="kanban-column" role="group" aria-label={group.name} style={{ flex: '1 0 230px', maxWidth: 340, minHeight: 160, borderTop: `3px solid ${group.color || 'var(--border-light)'}`, outline: isOver ? '2px solid var(--business)' : 'none' }}>
      <div className="flex items-center gap-2" style={{ marginBottom: 12 }}>
        <span style={{ flex: 1, fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>{group.name}</span>
        <span style={{ fontSize: 12, color: 'var(--text-3)' }}>{count}</span>
        <button className="btn-icon" style={{ padding: 3 }} aria-label={`Add a task to ${group.name}`} onClick={onAdd}><Plus size={13} /></button>
      </div>
      {children}
    </div>
  )
}

function Card({ item, area, owner, waiting, showArea, groups, groupKey, onEdit, onMove }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: item.id })
  return (
    <div ref={setNodeRef} className="kanban-card" style={{
      borderLeft: `3px solid ${areaStyle(area).color}`, cursor: 'default',
      transform: transform ? `translate(${transform.x}px, ${transform.y}px)` : undefined,
      zIndex: isDragging ? 20 : undefined, position: 'relative', opacity: isDragging ? 0.85 : 1,
    }}>
      <div className="flex items-start gap-1">
        <button onClick={() => onEdit(item)} style={{ flex: 1, minWidth: 0, background: 'none', textAlign: 'left', padding: 0, fontSize: 13, lineHeight: 1.4, color: item.done ? 'var(--text-3)' : 'var(--text)', textDecoration: item.done ? 'line-through' : 'none' }}>
          {item.is_milestone && <Flag size={11} aria-label="Milestone" color={areaStyle(area).color} style={{ display: 'inline', marginRight: 4 }} />}
          {item.title}
        </button>
        <span {...listeners} {...attributes} aria-label={`Drag ${item.title}`} style={{ cursor: 'grab', color: 'var(--text-3)', touchAction: 'none', padding: 2 }}><GripVertical size={13} /></span>
      </div>
      {!item.done && waiting.length > 0 && <p style={{ fontSize: 11, color: 'var(--warning)' }}><Lock size={10} style={{ display: 'inline' }} /> {waiting.map(w => w.title).join(', ')}</p>}
      <p style={{ fontSize: 11, color: 'var(--text-3)', margin: '3px 0 6px' }}>
        {item.priority_level && !item.done && <span style={{ color: PRIORITY_COLORS[item.priority_level], fontWeight: 700 }}>{PRIORITY_LABELS[item.priority_level]} · </span>}
        {showArea && `${area?.name} · `}{owner} {!item.done && <DueLabel item={item} />}
        {(item.labels || []).map(l => <span key={l} className="business-label">{l}</span>)}
      </p>
      <select value={groupKey} onChange={e => onMove(item, e.target.value)} aria-label={`Move ${item.title}`} style={{ fontSize: 11, padding: '3px 6px', width: 'auto', maxWidth: '100%' }}>
        {groups.map(g => <option key={g.key} value={g.key}>{g.name}</option>)}
      </select>
    </div>
  )
}
