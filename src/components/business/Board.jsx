import { useState } from 'react'
import { DndContext, PointerSensor, TouchSensor, KeyboardSensor, useSensor, useSensors, useDraggable, useDroppable, pointerWithin, rectIntersection } from '@dnd-kit/core'
import { Lock, Flag, GripVertical, Plus } from 'lucide-react'
import { PRIORITY_COLORS, PRIORITY_LABELS } from '../../lib/constants'
import useTaskContextMenu from '../../hooks/useTaskContextMenu'
import DueLabel from './DueLabel'
import { AddSection, MoreButton, SectionMenu, SectionName } from './Sections'

const DONE_SHOWN = 8
// Whichever column the pointer is over; keyboard dragging falls back to overlap.
const collide = args => { const hit = pointerWithin(args); return hit.length ? hit : rectIntersection(args) }

// Columns are whatever the tasks are grouped by; dropping a card changes that field.
// When they're sections, the columns themselves can be added, renamed and moved.
export default function Board({ groups, areaOf, colourOf, projectOf, members, waitingOn, showArea, byStage, onEdit, onAdd, onMove, onSections, onAddSection, onToggle, onDuplicate, onFollowUp }) {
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

  const [shown, setShown] = useState([]) // columns showing what's done
  const [menu, setMenu] = useState({}) // one column's menu or name at a time
  const columns = onSections ? groups.filter(g => g.section) : []
  function place(column, to) {
    const ids = columns.map(g => g.key), from = ids.indexOf(column.key)
    if (to === from || to < 0 || to >= ids.length) return
    ids.splice(to, 0, ids.splice(from, 1)[0])
    onSections.arrange(column.section.area_id, ids)
  }

  return (
    <DndContext sensors={sensors} collisionDetection={collide} onDragEnd={({ active, over }) => {
      const column = columns.find(g => active.id === `column-${g.key}`)
      if (column) { const to = columns.findIndex(g => g.key === over?.id); if (to >= 0) place(column, to); return }
      const task = groupOf(active.id)?.tasks.find(t => t.id === active.id)
      if (task && over) moveTo(task, over.id)
    }}>
      <div className="kanban-board" style={{ alignItems: 'flex-start' }}>
        {groups.map(g => {
          const open = g.tasks.filter(t => !t.done), done = g.tasks.filter(t => t.done)
          return (
            <Column key={g.key} group={g} open={menu.key === g.key ? menu.what : ''} setOpen={what => setMenu({ key: g.key, what })} onSections={g.section && onSections} at={columns.indexOf(g)} last={columns.length - 1} onPlace={to => place(g, to)} count={byStage && g.key === 'done' ? done.length : open.length} onAdd={() => onAdd(g.patch)}>
              {(byStage || shown.includes(g.key) ? [...open, ...done.slice(0, DONE_SHOWN)] : open).map(t => (
                <Card key={t.id} item={t} colour={colourOf(t)} project={projectOf(t)} area={areaOf(t)} waiting={waitingOn(t)} showArea={showArea} groups={groups} groupKey={g.key}
                  owner={members.find(m => m.user_id === t.owner_id)?.display_name || 'No owner'} onEdit={onEdit} onMove={moveTo} onToggle={onToggle} onDuplicate={onDuplicate} onFollowUp={onFollowUp} />
              ))}
              {!byStage && done.length > 0 && <button type="button" className="kanban-done" onClick={() => setShown(shown.includes(g.key) ? shown.filter(k => k !== g.key) : [...shown, g.key])}>{shown.includes(g.key) ? 'Hide' : 'Show'} {done.length} done</button>}
              {(byStage || shown.includes(g.key)) && done.length > DONE_SHOWN && <p style={{ fontSize: 13 }}>and {done.length - DONE_SHOWN} more done</p>}
            </Column>
          )
        })}
        {onAddSection && <AddSection className="column" onAdd={onAddSection} />}
      </div>
    </DndContext>
  )
}

function Column({ group, count, onAdd, onSections, at, last, onPlace, open, setOpen, children }) {
  const { setNodeRef, isOver } = useDroppable({ id: group.key })
  const { attributes, listeners, setNodeRef: setGrip, transform } = useDraggable({ id: `column-${group.key}`, disabled: !onSections })
  const section = group.section
  return (
    <div ref={setNodeRef} className="kanban-column" role="group" aria-label={group.name} style={{ flex: '1 0 250px', maxWidth: 340, minHeight: 160, position: 'relative', ...(transform ? { transform: `translate(${transform.x}px, ${transform.y}px)`, zIndex: 25, opacity: .85 } : {}), borderTop: `3px solid ${group.color || 'var(--border-light)'}`, outline: isOver ? '2px solid var(--business)' : 'none' }}>
      <div className="flex items-center gap-2" style={{ marginBottom: 12 }}>
        {onSections && <span ref={setGrip} {...listeners} {...attributes} aria-label={`Move the ${group.name} column`} className="section-grip"><GripVertical size={15} /></span>}
        {open === 'name' ? <SectionName section={section} onRename={onSections.rename} onClose={() => setOpen('')} />
          : onSections ? <button type="button" className="section-title" title="Rename" onClick={() => setOpen('name')}>{group.name}</button> : <span className="section-title">{group.name}</span>}
        <span style={{ fontSize: 13.5, color: 'var(--text-2)' }}>{count}</span>
        {onSections && <MoreButton name={group.name} open={open === 'menu'} onClick={() => setOpen(open === 'menu' ? '' : 'menu')} />}
        <button className="btn-icon" style={{ padding: 3 }} aria-label={`Add a task to ${group.name}`} onClick={onAdd}><Plus size={13} /></button>
      </div>
      {open === 'menu' && <SectionMenu section={section} words={['Move left', 'Move right']} back={at > 0 && (() => onPlace(at - 1))} on={at < last && (() => onPlace(at + 1))} onRename={() => setOpen('name')} onRemove={() => onSections.remove(section, true)} />}
      {children}
    </div>
  )
}

function Card({ item, colour, project, area, owner, waiting, showArea, groups, groupKey, onEdit, onMove, onToggle, onDuplicate, onFollowUp }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: item.id })
  const { onContextMenu, menu } = useTaskContextMenu(item, { onToggle, onDuplicate, onFollowUp })
  return (
    <div ref={setNodeRef} className="kanban-card" onContextMenu={onContextMenu} style={{
      borderLeft: `4px solid ${colour}`, cursor: 'default',
      transform: transform ? `translate(${transform.x}px, ${transform.y}px)` : undefined,
      zIndex: isDragging ? 20 : undefined, position: 'relative', opacity: isDragging ? 0.85 : 1,
    }}>
      {menu}
      <div className="flex items-start gap-1">
        <button onClick={() => onEdit(item)} style={{ flex: 1, minWidth: 0, background: 'none', textAlign: 'left', padding: 0, fontSize: 14.5, lineHeight: 1.4, color: item.done ? 'var(--text-3)' : 'var(--text)', textDecoration: item.done ? 'line-through' : 'none' }}>
          {item.is_milestone && <Flag size={11} aria-label="Milestone" color={colour} style={{ display: 'inline', marginRight: 4 }} />}
          {item.title}
        </button>
        <span {...listeners} {...attributes} aria-label={`Drag ${item.title}`} style={{ cursor: 'grab', color: 'var(--text-3)', touchAction: 'none', padding: 2 }}><GripVertical size={13} /></span>
      </div>
      {!item.done && waiting.length > 0 && <p style={{ fontSize: 13, color: 'var(--warning)' }}><Lock size={10} style={{ display: 'inline' }} /> {waiting.map(w => w.title).join(', ')}</p>}
      <p style={{ fontSize: 13, color: 'var(--text-2)', margin: '4px 0 0' }}>
        {item.priority_level && !item.done && <span style={{ color: PRIORITY_COLORS[item.priority_level], fontWeight: 700 }}>{PRIORITY_LABELS[item.priority_level]} · </span>}
        {showArea && `${area?.name} · `}{owner} {!item.done && <DueLabel item={item} />}
        {(item.labels || []).map(l => <span key={l} className="business-label">{l}</span>)}
      </p>
      {project && <p className="business-place" style={{ marginTop: 6 }}><i style={{ background: colour }} />{project.name}</p>}
      <select className="kanban-move" value={groupKey} onChange={e => onMove(item, e.target.value)} aria-label={`Move ${item.title}`} style={{ fontSize: 13, padding: '4px 8px', width: 'auto', maxWidth: '100%', marginTop: 8 }}>
        {groups.map(g => <option key={g.key} value={g.key}>{g.name}</option>)}
      </select>
    </div>
  )
}
