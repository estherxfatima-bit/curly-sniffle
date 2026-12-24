import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useSortable, SortableContext, rectSortingStrategy, arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { Check, Folder as FolderIcon, GripVertical, Palette, Scaling } from 'lucide-react'
import { useWidgetLayout } from '../../hooks/useWidgetLayout'
import { byUrgency, dueState, paths, statusOf } from '../../lib/business'
import DueLabel from './DueLabel'
import Face from './Face'
import Folder from './Folder'
import Health from './Health'
import Sizer from './Sizer'

// Small is just the folder. Bigger adds where it's at and what's next.
const TASKS = { square: 3, wide: 5 }
const FOLDER = { min: 80, max: 300, start: 150 }

// The way in to each business, grouped by who's in it. Everyone sets their own
// sizes and order.
export default function Doors({ groups, items, userId, onSpace, onError }) {
  const layout = useWidgetLayout(userId, 'business:doors')
  const [editing, setEditing] = useState(false)
  const [dragging, setDragging] = useState(null) // folder size while the slider moves
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  if (layout.order === undefined) return null
  const kept = layout.order || [], place = a => { const i = kept.findIndex(k => k.id === a.id); return i < 0 ? kept.length : i }
  const shown = groups.map(g => ({ ...g, areas: [...g.areas].sort((a, b) => place(a) - place(b) || (statusOf(b) === 'active') - (statusOf(a) === 'active')) }))
  const sizeOf = a => kept.find(k => k.id === a.id)?.size || 'small'

  // How big the folders are is kept alongside the order.
  const savedWidth = kept.find(k => k.id === 'folders')?.width || FOLDER.start, width = dragging || savedWidth
  async function save(order, to = savedWidth) {
    const err = await layout.save(order && [...order, { id: 'folders', width: to }])
    if (err) onError(`Your layout didn't save: ${err.message}`)
  }
  const list = areas => areas.map(a => ({ id: a.id, size: sizeOf(a) }))
  const all = () => shown.flatMap(g => list(g.areas))
  const keepWidth = () => { if (dragging) { save(all(), dragging); setDragging(null) } }
  const dropped = group => ({ active, over }) => {
    if (!over || active.id === over.id) return
    const at = id => group.areas.findIndex(a => a.id === id)
    save(shown.flatMap(g => list(g === group ? arrayMove(g.areas, at(active.id), at(over.id)) : g.areas)))
  }

  return shown.map((group, n) => (
    <section key={group.space.id} className="business-family" aria-label={group.name}>
      <header>
        <h2>{group.name}</h2>
        {groups.length > 1 && <p>{group.space.members.length > 1 ? `${group.space.name}. You both see and change everything here.` : 'Private. Nobody else can see these.'}</p>}
        <Link to="/business/settings" className="business-more" onClick={() => onSpace(group.space.id)}>Add a business</Link>
        {n === 0 && <label className="business-folder-size"><span className="sr-only">Folder size</span><FolderIcon size={13} aria-hidden="true" /><input type="range" min={FOLDER.min} max={FOLDER.max} step="10" value={width} onChange={e => setDragging(Number(e.target.value))} onPointerUp={keepWidth} onKeyUp={keepWidth} onBlur={keepWidth} /><FolderIcon size={20} aria-hidden="true" /></label>}
        {n === 0 && editing && layout.order && <button className="btn btn-sm btn-ghost" onClick={() => save(null)}>Back to how it started</button>}
        {n === 0 && <button className={`btn btn-sm ${editing ? 'btn-business' : 'btn-ghost'}`} aria-pressed={editing} onClick={() => setEditing(v => !v)}>{editing ? <><Check size={13} /> Done</> : <><Scaling size={13} /> Resize and move</>}</button>}
      </header>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={dropped(group)}>
        <SortableContext items={group.areas.map(a => a.id)} strategy={rectSortingStrategy}>
          <div className="business-doors" style={{ '--folder': `${width}px` }}>
            {group.areas.map(a => <Door key={a.id} area={a} members={group.space.members} items={items} size={sizeOf(a)} editing={editing} onSize={size => save(all().map(k => (k.id === a.id ? { ...k, size } : k)))} />)}
          </div>
        </SortableContext>
      </DndContext>
    </section>
  ))
}

function Door({ area, items, members, size, editing, onSize }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: area.id, disabled: !editing })
  const open = items.filter(t => t.area_id === area.id && t.kind === 'task' && !t.done).sort(byUrgency)
  const late = open.filter(t => dueState(t) === 'overdue').length
  const people = members.length > 1 ? [...members.map(m => [m, open.filter(t => t.owner_id === m.user_id).length]), [null, open.filter(t => !t.owner_id).length]] : []
  const full = size !== 'small'
  return (
    <article ref={setNodeRef} className={`business-door ${size} ${full ? 'card' : ''} ${editing ? 'editing' : ''}`} aria-label={area.name} style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1, zIndex: isDragging ? 10 : undefined }}>
      {editing && <div className="business-door-edit">
        <span {...attributes} {...listeners} aria-label={`Drag ${area.name}`}><GripVertical size={14} /></span>
        <Sizer label={area.name} size={size} onSize={onSize} />
        <Link to={paths.area(area.id, 'settings')} className="btn-icon" aria-label={`Change ${area.name}'s folder`} title="Change the folder"><Palette size={14} /></Link>
      </div>}
      <div className="business-door-in" inert={editing}>
        <div className="business-door-folder"><Folder area={area} /></div>
        <div className="business-door-about">
          <h3><Link to={paths.area(area.id)}>{area.name}</Link></h3>
          <Health area={area} />
          {full && <p className="business-clamp">{area.summary || 'No update yet. Go in and say where this is at.'}</p>}
          <p className="business-door-count">{open.length ? `${open.length} to do` : 'Nothing to do yet'}{late > 0 && <b>, {late} overdue</b>}</p>
          {full && open.length > 0 && people.length > 0 && <div className="business-door-who">{people.map(([m, count]) => <span key={m?.user_id || 'nobody'} title={`${m?.display_name || 'Nobody'}: ${count}`}><Face person={m} size={22} /><span className="sr-only">{m?.display_name || 'Nobody'}</span> {count}</span>)}</div>}
        </div>
        {full && open.length > 0 && <ul aria-label={`Next in ${area.name}`}>{open.slice(0, TASKS[size]).map(t => <li key={t.id}><Link to={paths.task(t)}>{t.title}</Link><DueLabel item={t} short /></li>)}</ul>}
      </div>
    </article>
  )
}
