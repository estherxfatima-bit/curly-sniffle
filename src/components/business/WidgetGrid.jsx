import { useState } from 'react'
import { useSortable, SortableContext, rectSortingStrategy, arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { Check, GripVertical, LayoutGrid, Pencil, Plus, X } from 'lucide-react'
import Sizer from './Sizer'
import WidgetMaker from './WidgetMaker'

// A page someone arranges for themselves: drag, resize, take off, add back, or
// make their own. A made one carries its settings as `custom`.
export default function WidgetGrid({ order, fallback, available, render, maker, onSave }) {
  const [editing, setEditing] = useState(false)
  const [making, setMaking] = useState(null) // 'new', or the one being changed
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  if (order === undefined) return null
  const known = id => available.find(w => w.id === id)
  const current = (order || fallback).filter(w => w.custom || known(w.id))
  const off = available.filter(w => !current.some(c => c.id === w.id))
  const change = (id, patch) => onSave(current.map(w => (w.id === id ? { ...w, ...patch } : w)))

  const labelOf = w => (w.custom ? maker.nameOf(w.custom) : known(w.id).label)
  function made(custom) {
    if (making === 'new') onSave([{ id: `custom-${1 + Math.max(0, ...current.map(w => Number(w.id.split('custom-')[1]) || 0))}`, size: custom.show === 'number' ? 'small' : 'square', custom }, ...current])
    else change(making.id, { custom })
    setMaking(null)
  }
  const takeOff = w => { if (!w.custom || confirm(`Delete "${labelOf(w)}"? You'd have to make it again.`)) onSave(current.filter(x => x.id !== w.id)) }

  function dropped({ active, over }) {
    const at = id => current.findIndex(w => w.id === id)
    if (over && active.id !== over.id) onSave(arrayMove(current, at(active.id), at(over.id)))
  }

  return (
    <section aria-label="Widgets">
      <div className="flex items-center gap-2 mb-3" style={{ justifyContent: 'flex-end' }}>
        {editing && order && <button className="btn btn-sm btn-ghost" style={{ marginRight: 'auto' }} onClick={() => onSave(null)}>Back to how it started</button>}
        <button className="btn btn-sm btn-ghost" onClick={() => setMaking('new')}><Plus size={13} /> Make your own widget</button>
        <button className={`btn btn-sm ${editing ? 'btn-business' : 'btn-ghost'}`} aria-pressed={editing} onClick={() => setEditing(v => !v)}>{editing ? <><Check size={13} /> Done</> : <><LayoutGrid size={13} /> Edit widgets</>}</button>
      </div>

      {editing && (
        <div className="business-shelf" role="group" aria-label="Widgets you can add">
          <h3>Add a widget</h3>
          <p style={{ fontSize: 13, margin: '2px 0 12px' }}>{off.length ? 'Only you see your arrangement. Drag the ones below to reorder them.' : 'They are all on the page.'}</p>
          <div className="business-shelf-grid">
            {off.map(w => <button key={w.id} onClick={() => onSave([...current, { id: w.id, size: 'square' }])} aria-label={`Add ${w.label}`}><Plus size={14} /><span><strong>{w.label}</strong><small>{w.about}</small></span></button>)}
          </div>
        </div>
      )}

      {current.length === 0 && !editing && <p className="card" style={{ fontSize: 14 }}>No widgets here. Press Edit widgets to choose some.</p>}
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={dropped}>
        <SortableContext items={current.map(w => w.id)} strategy={rectSortingStrategy}>
          <div className="business-widgets">
            {current.map(w => <Widget key={w.id} id={w.id} label={labelOf(w)} size={w.size || 'square'} editing={editing} onSize={size => change(w.id, { size })} onChange={w.custom && (() => setMaking(w))} onRemove={() => takeOff(w)}>{render(w.id, w.custom)}</Widget>)}
          </div>
        </SortableContext>
      </DndContext>
      {making && <WidgetMaker start={making.custom} ctx={maker.ctx} one={maker.one} style={maker.style} preview={custom => render('custom', custom)} onSave={made} onClose={() => setMaking(null)} />}
    </section>
  )
}

function Widget({ id, label, size, editing, onSize, onChange, onRemove, children }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled: !editing })
  return (
    <div ref={setNodeRef} className={`business-widget ${size} ${editing ? 'editing' : ''}`} data-widget={id} style={{ transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1, zIndex: isDragging ? 10 : undefined }}>
      {editing && (
        <div className="business-widget-bar">
          <span {...attributes} {...listeners} aria-label={`Drag ${label}`}><GripVertical size={14} /> {label}</span>
          <Sizer label={label} size={size} onSize={onSize} />
          {onChange && <button className="btn-icon" onClick={onChange} aria-label={`Change ${label}`} title="Change"><Pencil size={13} /></button>}
          <button className="btn-icon" onClick={onRemove} aria-label={`Take off ${label}`} title="Take off"><X size={14} /></button>
        </div>
      )}
      <div inert={editing}>{children}</div>
    </div>
  )
}
