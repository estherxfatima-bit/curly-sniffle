import { useState } from 'react'
import { List, Columns3, GanttChart, Plus } from 'lucide-react'
import { isPressing, sortTasks, openBlockers } from '../../lib/business'
import TaskRow from './TaskRow'
import Board from './Board'
import Timeline from './Timeline'

const VIEWS = [['list', 'List', List], ['board', 'Board', Columns3], ['timeline', 'Timeline', GanttChart]]
const KEY = 'business-task-view'
const NO_SECTION = 'Everything else'

function savedView() {
  try { return localStorage.getItem(KEY) || 'list' } catch { return 'list' }
}

// The same tasks as a list by section, a board by stage, or a timeline.
export default function TaskViews({ items, allItems, blockers, areas, members, pulled, showArea, onAdd, onEdit, onToggle, onPull, onMove, extra }) {
  const [view, setView] = useState(savedView)
  const [owner, setOwner] = useState('all')
  const [showDone, setShowDone] = useState(false)
  const pick = v => { setView(v); try { localStorage.setItem(KEY, v) } catch { /* private browsing */ } }

  const tasks = items.filter(i => i.kind === 'task' && (owner === 'all' || !i.owner_id || i.owner_id === owner))
  const areaOf = i => areas.find(a => a.id === i.area_id)
  const waitingOn = i => openBlockers(i, blockers, allItems)
  const open = tasks.filter(i => !i.done).sort((a, b) => (isPressing(b) - isPressing(a)) || sortTasks(a, b))
  const done = tasks.filter(i => i.done).sort((a, b) => (a.done_at < b.done_at ? 1 : -1))
  const groupOf = i => i.section || (showArea ? areaOf(i)?.name : null) || NO_SECTION
  const groups = [...new Set(open.map(groupOf))].sort((a, b) => (a === NO_SECTION) - (b === NO_SECTION))
  const row = i => (
    <TaskRow key={i.id} item={i} area={areaOf(i)} members={members} pulled={pulled} showArea={showArea}
      waitingOn={waitingOn(i)} onToggle={onToggle} onEdit={onEdit} onPull={onPull} />
  )

  return (
    <section className="card" aria-label="Tasks" style={{ minWidth: 0 }}>
      <div className="flex items-center gap-2 wrap mb-3">
        <h3 style={{ marginRight: 'auto' }}>Tasks</h3>
        <select value={owner} onChange={e => setOwner(e.target.value)} aria-label="Whose tasks" style={{ width: 'auto', fontSize: 12, padding: '5px 8px' }}>
          <option value="all">Everyone</option>
          {members.map(m => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}
        </select>
        <div className="flex gap-1" role="group" aria-label="View">
          {VIEWS.map(([id, label, Icon]) => (
            <button key={id} className={`btn btn-xs ${view === id ? 'btn-business' : 'btn-ghost'}`} aria-pressed={view === id} onClick={() => pick(id)}><Icon size={12} /> {label}</button>
          ))}
        </div>
        {extra}
        <button className="btn btn-xs btn-ghost" onClick={() => onAdd('task')}><Plus size={11} /> Add</button>
      </div>

      {tasks.length === 0 ? (
        <p style={{ fontSize: 13, fontStyle: 'italic', padding: '10px 0' }}>No tasks yet.</p>
      ) : view === 'board' ? (
        <Board tasks={tasks} areaOf={areaOf} members={members} waitingOn={waitingOn} showArea={showArea} onEdit={onEdit} onMove={onMove} />
      ) : view === 'timeline' ? (
        <Timeline tasks={tasks} allItems={allItems} blockers={blockers} areaOf={areaOf} onEdit={onEdit} />
      ) : (
        <>
          {open.length === 0 && <p style={{ fontSize: 13, fontStyle: 'italic', padding: '10px 0' }}>All done.</p>}
          {groups.map(g => (
            <div key={g} style={{ marginBottom: 18 }}>
              {(groups.length > 1 || g !== NO_SECTION) && <h4 style={{ color: 'var(--text-2)', padding: '6px 0 2px' }}>{g}</h4>}
              {open.filter(i => groupOf(i) === g).map(row)}
            </div>
          ))}
          {done.length > 0 && (
            <button className="btn btn-xs btn-ghost" aria-expanded={showDone} onClick={() => setShowDone(v => !v)}>{showDone ? 'Hide' : 'Show'} done ({done.length})</button>
          )}
          {showDone && done.slice(0, 40).map(row)}
        </>
      )}
    </section>
  )
}
