import { useState } from 'react'
import { DndContext, MouseSensor, useSensor, useSensors, useDraggable, useDroppable, pointerWithin } from '@dnd-kit/core'
import { addDays, addMonths, differenceInCalendarDays, eachDayOfInterval, endOfMonth, endOfWeek, format, isSameMonth, parseISO, startOfMonth, startOfWeek } from 'date-fns'
import { ChevronLeft, ChevronRight, Flag, Plus } from 'lucide-react'
import { areaStyle, dueState } from '../../lib/business'

const iso = d => format(d, 'yyyy-MM-dd')
const SHOWN = 3
const WEEK = { weekStartsOn: 1 }

// Month grid of due dates. Drag a task to another day to move it; pick a day to see it in full.
export default function TaskCalendar({ tasks, areaOf, row, onAdd, onPatch }) {
  const [month, setMonth] = useState(() => startOfMonth(new Date()))
  const [day, setDay] = useState(() => iso(new Date()))
  const sensors = useSensors(useSensor(MouseSensor, { activationConstraint: { distance: 6 } }))
  const days = eachDayOfInterval({ start: startOfWeek(month, WEEK), end: endOfWeek(endOfMonth(month), WEEK) })
  const on = date => tasks.filter(t => t.due_date === date).sort((a, b) => a.done - b.done)
  const today = iso(new Date())
  const picked = on(day)
  const undated = tasks.filter(t => !t.done && !t.due_date).length

  function go(to) {
    setMonth(startOfMonth(to))
    setDay(isSameMonth(to, new Date()) ? today : iso(startOfMonth(to)))
  }
  function drop({ active, over }) {
    const task = tasks.find(t => t.id === active.id)
    if (!task || !over || over.id === task.due_date) return
    const patch = { due_date: over.id }
    // Keep the length of the task the same.
    if (task.start_date) patch.start_date = iso(addDays(parseISO(task.start_date), differenceInCalendarDays(parseISO(over.id), parseISO(task.due_date))))
    onPatch([task.id], patch)
    setDay(over.id)
  }

  return (
    <div>
      <div className="flex items-center gap-1 mb-3">
        <h3 aria-live="polite" style={{ marginRight: 'auto' }}>{format(month, 'MMMM yyyy')}</h3>
        <button className="btn-icon" onClick={() => go(addMonths(month, -1))} aria-label="Previous month"><ChevronLeft size={16} /></button>
        <button className="btn btn-xs btn-ghost" onClick={() => go(new Date())}>Today</button>
        <button className="btn-icon" onClick={() => go(addMonths(month, 1))} aria-label="Next month"><ChevronRight size={16} /></button>
      </div>
      <DndContext sensors={sensors} collisionDetection={pointerWithin} onDragEnd={drop}>
        <div className="business-cal">
          {days.slice(0, 7).map(d => <div key={+d} className="business-cal-head">{format(d, 'EEE')}</div>)}
          {days.map(d => {
            const date = iso(d), list = on(date)
            return (
              <Day key={date} date={date} label={`${format(d, 'd MMMM')}, ${list.length} ${list.length === 1 ? 'task' : 'tasks'}`} number={format(d, 'd')}
                muted={!isSameMonth(d, month)} isToday={date === today} selected={date === day} onPick={() => setDay(date)}>
                {list.slice(0, SHOWN).map(t => <Chip key={t.id} task={t} color={areaStyle(areaOf(t)).color} onPick={() => setDay(date)} />)}
                {list.length > SHOWN && <button className="business-cal-more" onClick={() => setDay(date)}>+{list.length - SHOWN}<span> more</span></button>}
              </Day>
            )
          })}
        </div>
      </DndContext>
      <p style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 8 }}>Tasks show on the day they're due.<span className="business-cal-hint"> Drag one to another day to move it.</span>{undated > 0 && ` ${undated} open ${undated === 1 ? 'task has' : 'tasks have'} no date, so ${undated === 1 ? "it isn't" : "they aren't"} here.`}</p>
      <div style={{ marginTop: 18 }}>
        <div className="flex items-center justify-between">
          <h4>{format(parseISO(day), 'EEEE d MMMM')}</h4>
          <button className="btn btn-xs btn-ghost" onClick={() => onAdd({ due_date: day })}><Plus size={11} /> Task on this day</button>
        </div>
        {picked.length === 0 ? <p style={{ fontSize: 13, fontStyle: 'italic', padding: '8px 0' }}>Nothing due.</p> : picked.map(row)}
      </div>
    </div>
  )
}

function Day({ date, label, number, muted, isToday, selected, onPick, children }) {
  const { setNodeRef, isOver } = useDroppable({ id: date })
  return (
    <div ref={setNodeRef} data-date={date} className="business-cal-day" style={{ opacity: muted ? 0.5 : 1, background: selected ? 'var(--business-tint)' : undefined, outline: isOver ? '2px solid var(--business)' : 'none', outlineOffset: -2 }}>
      <button className="business-cal-number" aria-label={label} aria-pressed={selected} aria-current={isToday ? 'date' : undefined} onClick={onPick}><span style={isToday ? { background: 'var(--business)', color: '#fff' } : undefined}>{number}</span></button>
      {children}
    </div>
  )
}

function Chip({ task, color, onPick }) {
  const { listeners, setNodeRef, transform, isDragging } = useDraggable({ id: task.id })
  const late = dueState(task) === 'overdue' && !task.done
  return (
    <button ref={setNodeRef} {...listeners} className="business-cal-chip" title={task.title} aria-label={task.title} onClick={onPick} style={{
      '--chip': color, color: task.done ? 'var(--text-3)' : late ? 'var(--danger)' : 'var(--text)', textDecoration: task.done ? 'line-through' : 'none',
      transform: transform ? `translate(${transform.x}px, ${transform.y}px)` : undefined, position: 'relative', zIndex: isDragging ? 20 : undefined,
    }}>
      {task.is_milestone && <Flag size={9} color={color} style={{ display: 'inline', marginRight: 3 }} />}{task.title}
    </button>
  )
}
