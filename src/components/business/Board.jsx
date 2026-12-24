import { DndContext, PointerSensor, TouchSensor, KeyboardSensor, useSensor, useSensors, useDraggable, useDroppable } from '@dnd-kit/core'
import { Lock, Flag, GripVertical } from 'lucide-react'
import { STAGES, areaStyle, isPressing, sortTasks } from '../../lib/business'
import DueLabel from './DueLabel'

const DONE_SHOWN = 10

export default function Board({ tasks, areaOf, members, waitingOn, showArea, onEdit, onMove }) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  )

  function onDragEnd({ active, over }) {
    const item = tasks.find(t => t.id === active.id)
    if (item && over && over.id !== item.stage) onMove(item, over.id)
  }

  return (
    <DndContext sensors={sensors} onDragEnd={onDragEnd}>
      <div className="kanban-board">
        {STAGES.map(([id, label]) => {
          const all = tasks.filter(t => t.stage === id)
            .sort(id === 'done' ? (a, b) => (a.done_at < b.done_at ? 1 : -1) : (a, b) => (isPressing(b) - isPressing(a)) || sortTasks(a, b))
          return (
            <Column key={id} id={id} label={label} count={all.length}>
              {(id === 'done' ? all.slice(0, DONE_SHOWN) : all).map(t => (
                <Card key={t.id} item={t} area={areaOf(t)} waiting={waitingOn(t)} showArea={showArea}
                  owner={members.find(m => m.user_id === t.owner_id)?.display_name || 'Everyone'} onEdit={onEdit} onMove={onMove} />
              ))}
              {id === 'done' && all.length > DONE_SHOWN && <p style={{ fontSize: 12 }}>and {all.length - DONE_SHOWN} more in the list</p>}
            </Column>
          )
        })}
      </div>
    </DndContext>
  )
}

function Column({ id, label, count, children }) {
  const { setNodeRef, isOver } = useDroppable({ id })
  return (
    <div ref={setNodeRef} className="kanban-column" role="group" aria-label={label} style={{ flex: '1 0 220px', maxWidth: 'none', minHeight: 160, outline: isOver ? '2px solid var(--business)' : 'none' }}>
      <div className="kanban-column-header"><span>{label}</span><span>{count}</span></div>
      {children}
    </div>
  )
}

function Card({ item, area, owner, waiting, showArea, onEdit, onMove }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: item.id })
  return (
    <div ref={setNodeRef} className="kanban-card" style={{
      borderLeft: `3px solid ${areaStyle(area).color}`, cursor: 'default',
      transform: transform ? `translate(${transform.x}px, ${transform.y}px)` : undefined,
      zIndex: isDragging ? 20 : undefined, position: 'relative', opacity: isDragging ? 0.85 : 1,
    }}>
      <div className="flex items-start gap-1">
        <button onClick={() => onEdit(item)} style={{ flex: 1, minWidth: 0, background: 'none', textAlign: 'left', padding: 0, fontSize: 13, lineHeight: 1.4, color: item.done ? 'var(--text-3)' : 'var(--text)' }}>
          {item.is_milestone && <Flag size={11} aria-label="Milestone" color={areaStyle(area).color} style={{ display: 'inline', marginRight: 4 }} />}
          {item.title}
        </button>
        <span {...listeners} {...attributes} aria-label={`Drag ${item.title}`} style={{ cursor: 'grab', color: 'var(--text-3)', touchAction: 'none', padding: 2 }}><GripVertical size={13} /></span>
      </div>
      {!item.done && waiting.length > 0 && <p style={{ fontSize: 11, color: 'var(--warning)' }}><Lock size={10} style={{ display: 'inline' }} /> {waiting.map(w => w.title).join(', ')}</p>}
      <p style={{ fontSize: 11, color: 'var(--text-3)', margin: '3px 0 6px' }}>{showArea && `${area?.name} · `}{owner} {!item.done && <DueLabel item={item} />}</p>
      <select value={item.stage} onChange={e => onMove(item, e.target.value)} aria-label={`Move ${item.title}`} style={{ fontSize: 11, padding: '3px 6px', width: 'auto' }}>
        {STAGES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
    </div>
  )
}
