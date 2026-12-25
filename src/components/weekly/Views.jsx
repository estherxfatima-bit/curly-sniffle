import { Fragment, useState } from 'react'
import { createPortal } from 'react-dom'
import { DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, pointerWithin, rectIntersection, useDraggable, useDroppable, useSensor, useSensors } from '@dnd-kit/core'
import { byPriority, colourVars, oftenOf, stateOf, whenText } from '../../lib/weekly'
import { High, Mark, Pill, Tick } from './bits'

// Every view gets the same things: tasks, cats, goals, colours, now, open (an
// id), onOpen(id, start), onTick(task) and inside(task), what an open task shows.
const catOf = (cats, t) => cats.find(c => c.id === t.area) || cats[cats.length - 1]
const Note = ({ task }) => (task.notes && stateOf(task) ? <p className="wk-note">{task.notes}{task.noteIsMine && <small> (only you see this)</small>}</p> : null)
const Subs = ({ task }) => (task.subtasks?.length ? <span>{task.subtasks.filter(s => s.complete).length} of {task.subtasks.length} steps</span> : null)

export function ListView({ tasks, cats, colours, now, open, onOpen, onTick, inside }) {
  const groups = cats.map(c => ({ c, list: tasks.filter(t => catOf(cats, t).id === c.id).sort(byPriority) })).filter(g => g.list.length)
  // Two columns that stay put when a task opens.
  const cols = [[], []], size = [0, 0]
  for (const g of groups) { const i = size[0] <= size[1] ? 0 : 1; cols[i].push(g); size[i] += g.list.length + 1.5 }
  return (
    <div className="wk-list">{cols.map((col, i) => col.length > 0 && <div key={i}>{col.map(({ c, list }) => (
      <section key={c.id}>
        <h2 className={colours ? 'colour' : ''} style={colours ? colourVars(c.colour) : undefined}>{c.name}</h2>
        {list.map(t => (
          <article key={t.id} data-find={t.id} className={`${open === t.id ? 'is-open' : ''} ${stateOf(t)}`}>
            <div className="wk-row">
              <Tick task={t} onTick={onTick} />
              <button type="button" className="wk-name" aria-expanded={open === t.id} onClick={() => onOpen(open === t.id ? null : t.id)}><b>{t.specific_task}</b><span className="wk-meta">{!t.complete && <High task={t} />}{open !== t.id && <Subs task={t} />}<span>{whenText(t, now)}</span></span></button>
            </div>
            {open === t.id ? inside(t) : <Note task={t} />}
          </article>
        ))}
      </section>
    ))}</div>)}</div>
  )
}

const COLS = [
  ['task', 'Task', () => 0], ['area', 'Category', (t, x) => x.cats.findIndex(c => c.id === catOf(x.cats, t).id)], ['often', 'How often', t => ['Daily', '3x/week', '2x/week', 'Days', 'One-off'].indexOf(oftenOf(t))],
  ['goal', 'Goal', (t, x) => { const i = x.goals.findIndex(g => g.id === t.goal_id); return i < 0 ? 99 : i }], ['note', 'What happened', t => ['', 'not_done', 'partly', 'done'].indexOf(stateOf(t))],
]
export function TableView(x) {
  const { tasks, cats, goals, colours, now, open, onOpen, onTick, inside } = x
  const [by, setBy] = useState('area')
  const rank = COLS.find(c => c[0] === by)[2]
  const rows = [...tasks].sort((a, b) => rank(a, x) - rank(b, x) || byPriority(a, b) || (by === 'task' ? a.specific_task.localeCompare(b.specific_task) : 0))
  return (
    <div className="wk-table"><table>
      <thead><tr><th><span className="wk-sr">Done</span></th>{COLS.map(([id, name]) => <th key={id} aria-sort={by === id ? 'ascending' : 'none'}><button type="button" onClick={() => setBy(id)}>{name}</button></th>)}</tr></thead>
      <tbody>{rows.map(t => (
        <Fragment key={t.id}>
          <tr data-find={t.id} className={stateOf(t)}>
            <td><Tick task={t} onTick={onTick} /></td>
            <td><button type="button" className="wk-name" aria-expanded={open === t.id} onClick={() => onOpen(open === t.id ? null : t.id)}><b>{t.specific_task}</b></button>{!t.complete && <High task={t} />}</td>
            <td><Pill cat={catOf(cats, t)} colours={colours} /></td><td>{whenText(t, now)}</td><td>{goals.find(g => g.id === t.goal_id)?.primary_goal}</td><td className="wk-said">{stateOf(t) ? t.notes : ''}</td>
          </tr>
          {open === t.id && <tr className="wk-inside"><td colSpan={6}>{inside(t)}</td></tr>}
        </Fragment>
      ))}</tbody>
    </table></div>
  )
}

const tint = (colours, cat) => ({ className: colours ? 'colour' : '', style: colours ? colourVars(cat.colour) : undefined })
export function CardsView({ tasks, cats, colours, now, onOpen, onTick }) {
  const order = t => cats.indexOf(catOf(cats, t))
  return <div className="wk-cards">{[...tasks].sort((a, b) => order(a) - order(b) || byPriority(a, b)).map(t => {
    const cat = catOf(cats, t), { className, style } = tint(colours, cat)
    return (
      <article key={t.id} data-find={t.id} className={`${className} ${stateOf(t)}`} style={style}>
        <header><Pill cat={cat} colours={colours} /><Tick task={t} onTick={onTick} /></header>
        <button type="button" className="wk-name" onClick={() => onOpen(t.id)}><b>{t.specific_task}</b></button>
        <p className="wk-meta">{!t.complete && <High task={t} />}<Subs task={t} /><span>{whenText(t, now)}</span></p><Note task={t} />
      </article>
    )
  })}</div>
}

const COLUMNS = [['', 'To do'], ['partly', 'Partly'], ['done', 'Done'], ['not_done', 'Not done']]
function Card({ task, cat, colours, onOpen, lifted }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: task.id }), { className, style } = tint(colours, cat)
  return <article ref={setNodeRef} {...attributes} {...listeners} data-find={task.id} aria-label={task.specific_task} className={`${className} ${isDragging && !lifted ? 'moving' : ''}`} style={style} onClick={() => onOpen(task.id)}><Pill cat={cat} colours={colours} /><b>{task.specific_task}</b>{!task.complete && <High task={task} />}<Note task={task} /></article>
}
function Column({ id, name, count, children }) {
  const { setNodeRef, isOver } = useDroppable({ id: id || 'todo' })
  return <section ref={setNodeRef} className={isOver ? 'over' : ''}><h3>{id && <Mark state={id} small />}{name}<small>{count}</small></h3>{children}</section>
}
// The column under the pointer, or for the keyboard the one the card covers.
const under = args => { const hit = pointerWithin(args); return hit.length ? hit : rectIntersection(args) }

// Dropping on Partly or Not done opens the task and asks why.
export function KanbanView({ tasks, cats, colours, onOpen, onMove }) {
  const [held, setHeld] = useState(null)
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 6 } }), useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }), useSensor(KeyboardSensor, { keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] } }))
  const drop = ({ active, over }) => {
    setHeld(null)
    const task = tasks.find(t => t.id === active.id), to = over && (over.id === 'todo' ? '' : over.id)
    if (over && task && to !== stateOf(task)) onMove(task, to)
  }
  const lifted = held && tasks.find(t => t.id === held)
  return (
    <DndContext sensors={sensors} collisionDetection={under} onDragStart={({ active }) => setHeld(active.id)} onDragEnd={drop} onDragCancel={() => setHeld(null)}>
      <div className="wk-kanban">{COLUMNS.map(([id, name]) => {
        const list = tasks.filter(t => stateOf(t) === id).sort(byPriority)
        return <Column key={name} id={id} name={name} count={list.length}>{list.map(t => <Card key={t.id} task={t} cat={catOf(cats, t)} colours={colours} onOpen={onOpen} />)}{!list.length && <p>{id ? 'Drag a task here' : 'Nothing left'}</p>}</Column>
      })}</div>
      {createPortal(<DragOverlay dropAnimation={null}>{lifted && <div className="wk wk-kanban lifted"><article {...tint(colours, catOf(cats, lifted))}><Pill cat={catOf(cats, lifted)} colours={colours} /><b>{lifted.specific_task}</b></article></div>}</DragOverlay>, document.body)}
    </DndContext>
  )
}
