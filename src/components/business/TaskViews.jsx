import { useState } from 'react'
import { List, Columns3, GanttChart, Plus, ChartNoAxesColumn, ChevronDown, ChevronRight, ArrowUp, ArrowDown, Pencil, Trash2, CheckSquare, CalendarDays, SlidersHorizontal, X } from 'lucide-react'
import Glossary from './Glossary'
import { involves, isPressing, dueState, SORTS, GROUP_OPTIONS, STAGES, buildGroups, openBlockers } from '../../lib/business'
import { PRIORITY_LEVELS, PRIORITY_LABELS } from '../../lib/constants'
import TaskRow from './TaskRow'
import Board from './Board'
import Timeline from './Timeline'
import TaskCalendar from './TaskCalendar'
import TaskDashboard from './TaskDashboard'

const VIEWS = [['list', 'List', List], ['board', 'Board', Columns3], ['calendar', 'Calendar', CalendarDays], ['timeline', 'Timeline', GanttChart], ['dashboard', 'Dashboard', ChartNoAxesColumn]]
const KEY = 'business-tasks'
const DEFAULTS = { view: 'list', group: 'section', sort: 'due', boardGroup: 'stage' }
const DONE_SHOWN = 60
const SAVED = 'business-task-views'
const NO_FILTERS = { quick: '', project: '', owner: '', priority: '', label: '', text: '' }
const QUICK = [['', 'All'], ['mine', 'Mine'], ['pressing', 'Pressing'], ['overdue', 'Overdue'], ['waiting', 'Waiting'], ['unowned', 'No owner']]
const loadViews = () => { try { return JSON.parse(localStorage.getItem(SAVED) || '[]') } catch { return [] } }

function saved() {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { return DEFAULTS }
}

// Give it a project to show only that project's tasks.
export default function TaskViews({ items, blockers, sections, projects, project, areas, members, userId, quick, pulled, areaId, onArea, onAdd, onEdit, onToggle, onPull, onPatch, onSections, onTemplates }) {
  const [prefs, setPrefs] = useState(saved)
  const [filters, setFilters] = useState({ ...NO_FILTERS, quick: quick || '' })
  const [views, setViews] = useState(loadViews)
  const [showFilters, setShowFilters] = useState(false)
  const [closed, setClosed] = useState([])
  const [showDone, setShowDone] = useState(false)
  const [selecting, setSelecting] = useState(false)
  const [picked, setPicked] = useState([])
  const pref = (k, v) => setPrefs(p => {
    const next = { ...p, [k]: v }
    try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* private browsing */ }
    return next
  })
  const filter = (k, v) => setFilters(f => ({ ...f, [k]: v }))

  const all = items.filter(i => i.kind === 'task' && (project ? i.project_id === project.id : !areaId || i.area_id === areaId))
  const newTask = project ? { area_id: project.area_id, project_id: project.id } : { area_id: areaId }
  const labels = [...new Set(all.flatMap(t => t.labels || []))].sort((a, b) => a.localeCompare(b))
  const text = filters.text.trim().toLowerCase()
  const inQuick = {
    mine: t => involves(t, userId), pressing: t => isPressing(t), overdue: t => !t.done && dueState(t) === 'overdue',
    waiting: t => !t.done && (t.stage === 'waiting' || openBlockers(t, blockers, items).length > 0), unowned: t => !t.done && !t.owner_id,
  }[filters.quick]
  const tasks = all.filter(t =>
    (!inQuick || inQuick(t)) &&
    (!filters.project || t.project_id === filters.project) &&
    (!filters.owner || involves(t, filters.owner)) &&
    (!filters.priority || t.priority_level === filters.priority) &&
    (!filters.label || t.labels?.includes(filters.label)) &&
    (!text || `${t.title} ${t.detail || ''}`.toLowerCase().includes(text)))
  const filtering = Object.values(filters).some(Boolean)
  const keepViews = next => { setViews(next); try { localStorage.setItem(SAVED, JSON.stringify(next)) } catch { /* private browsing */ } }
  function saveView() {
    const name = window.prompt('Name this view')?.trim()
    if (name) keepViews([...views.filter(v => v.name !== name), { name, prefs, filters, areaId }])
  }

  const { view } = prefs
  const wanted = view === 'board' ? prefs.boardGroup : prefs.group
  const by = project && wanted === 'project' ? 'section' : wanted
  const shownAreas = areaId ? areas.filter(a => a.id === areaId) : areas
  const ctx = { sections, projects, areas: shownAreas, members, showArea: !areaId }
  const areaOf = i => areas.find(a => a.id === i.area_id)
  const waitingOn = i => openBlockers(i, blockers, items)
  const compare = SORTS[prefs.sort][1]
  const doneLast = (a, b) => a.done - b.done || (a.done ? ((a.done_at || '') < (b.done_at || '') ? 1 : -1) : compare(a, b))
  const visible = view === 'list' && !showDone && by !== 'stage' ? tasks.filter(t => !t.done) : tasks
  const groups = buildGroups(by, visible, ctx)
    .map(g => ({ ...g, tasks: [...g.tasks].sort(doneLast) }))
    // Hide empty catch-alls, and empty groups while filtering. Empty sections stay, so they can be filled.
    .filter(g => g.tasks.length > 0 || (!g.optional && !filtering && !project && ['section', 'stage'].includes(by)))
  const doneCount = tasks.filter(t => t.done).length

  const toggleClosed = key => setClosed(c => (c.includes(key) ? c.filter(k => k !== key) : [...c, key]))
  const pick = id => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]))
  async function bulk(patch) {
    if (await onPatch(picked, patch)) { setPicked([]); setSelecting(false) }
  }

  return (
    <section className="card" aria-label="Tasks" style={{ minWidth: 0 }}>
      <div className="flex items-center gap-2 wrap mb-3">
        <div className="flex gap-1 wrap" role="group" aria-label="View" style={{ marginRight: 'auto' }}>
          {VIEWS.map(([id, label, Icon]) => (
            <button key={id} className={`btn btn-sm ${view === id ? 'btn-business' : 'btn-ghost'}`} aria-pressed={view === id} onClick={() => pref('view', id)}><Icon size={13} /> {label}</button>
          ))}
        </div>
        <button className="btn btn-sm btn-ghost" aria-expanded={showFilters} onClick={() => setShowFilters(v => !v)}><SlidersHorizontal size={13} /> Group and filter{Object.entries(filters).some(([k, v]) => k !== 'quick' && v) ? ' (on)' : ''}</button>
        {areaId && <button className="btn btn-sm btn-ghost" onClick={() => onTemplates(areaId)}>Templates</button>}
        <button className="btn btn-sm btn-business" onClick={() => onAdd(newTask)}><Plus size={13} /> Task</button>
      </div>

      <div className="flex items-center gap-1 wrap mb-3" role="group" aria-label="Quick views">
        {QUICK.map(([id, name]) => <button key={id} className="business-chip" aria-pressed={filters.quick === id} onClick={() => filter('quick', id)}>{name}</button>)}
        {!project && views.map(v => (
          <span key={v.name} className="flex items-center"><button className="business-chip" onClick={() => { setPrefs({ ...DEFAULTS, ...v.prefs }); setFilters({ ...NO_FILTERS, ...v.filters }); onArea(areas.some(a => a.id === v.areaId) ? v.areaId : null) }}>{v.name}</button>
            <button className="btn-icon" style={{ padding: 3 }} aria-label={`Delete view ${v.name}`} onClick={() => keepViews(views.filter(x => x !== v))}><X size={10} /></button></span>
        ))}
        {filtering && <button className="btn btn-xs btn-ghost" onClick={() => setFilters(NO_FILTERS)}>Clear</button>}
      </div>

      {showFilters && <div className="business-filters mb-3">
        {!project && <Pick label="Area" value={areaId || ''} onChange={onArea} options={[['', 'All areas'], ...areas.map(a => [a.id, a.name])]} />}
        {(view === 'list' || view === 'board') && (
          <Pick label={view === 'board' ? 'Columns' : 'Group by'} value={by} onChange={v => pref(view === 'board' ? 'boardGroup' : 'group', v)}
            options={view === 'board' ? GROUP_OPTIONS.filter(([id]) => ['stage', 'section', 'priority', 'owner'].includes(id)) : GROUP_OPTIONS.filter(([id]) => (id !== 'area' || !areaId) && (id !== 'project' || !project))} />
        )}
        {(view === 'list' || view === 'board') && <Pick label="Sort by" value={prefs.sort} onChange={v => pref('sort', v)} options={Object.entries(SORTS).map(([id, [label]]) => [id, label])} />}
        {!project && projects.length > 0 && <Pick label="Project" value={filters.project} onChange={v => filter('project', v)} options={[['', 'Any'], ...projects.map(p => [p.id, p.name])]} />}
        <Pick label="Person" value={filters.owner} onChange={v => filter('owner', v)} options={[['', 'Anyone'], ...members.map(m => [m.user_id, m.display_name])]} />
        <Pick label="Priority" value={filters.priority} onChange={v => filter('priority', v)} options={[['', 'Any'], ...PRIORITY_LEVELS.map(p => [p, PRIORITY_LABELS[p]])]} />
        {labels.length > 0 && <Pick label="Label" value={filters.label} onChange={v => filter('label', v)} options={[['', 'Any'], ...labels.map(l => [l, l])]} />}
        <label><span>Find</span><input value={filters.text} onChange={e => filter('text', e.target.value)} placeholder="Search tasks" /></label>
        {!project && <button className="btn btn-xs btn-ghost" style={{ alignSelf: 'end' }} onClick={saveView}>Save this view</button>}
      </div>}

      {view === 'list' && (
        <div className="flex items-center gap-2 wrap mb-3">
          <button className="btn btn-xs btn-ghost" aria-pressed={selecting} onClick={() => { setSelecting(v => !v); setPicked([]) }}><CheckSquare size={11} /> {selecting ? 'Stop selecting' : 'Select several'}</button>
          {doneCount > 0 && by !== 'stage' && <button className="btn btn-xs btn-ghost" aria-pressed={showDone} onClick={() => setShowDone(v => !v)}>{showDone ? 'Hide' : 'Show'} done ({doneCount})</button>}
          {by === 'section' && areaId && <button className="btn btn-xs btn-ghost" onClick={() => onSections.add(areaId)}><Plus size={11} /> Section</button>}
        </div>
      )}

      {selecting && view === 'list' && (
        <div className="flex items-center gap-2 wrap mb-3" role="group" aria-label="Change selected tasks" style={{ position: 'sticky', top: 0, zIndex: 30, background: 'var(--business-tint)', borderRadius: 'var(--radius)', padding: '8px 12px' }}>
          <strong style={{ fontSize: 13 }}>{picked.length} selected</strong>
          <Bulk label="Move to section" disabled={!picked.length} onPick={v => { const s = sections.find(x => x.id === v); bulk({ area_id: s.area_id, section_id: s.id }) }} options={sections.filter(s => !areaId || s.area_id === areaId).map(s => [s.id, areaId ? s.name : `${areas.find(a => a.id === s.area_id)?.name} · ${s.name}`])} />
          {projects.length > 0 && <Bulk label="Move to project" disabled={!picked.length} onPick={v => bulk({ project_id: v === 'none' ? null : v })} options={[...projects.map(p => [p.id, p.name]), ['none', 'No project']]} />}
          <Bulk label="Set priority" disabled={!picked.length} onPick={v => bulk({ priority_level: v === 'none' ? null : v })} options={[...PRIORITY_LEVELS.map(p => [p, PRIORITY_LABELS[p]]), ['none', 'No priority']]} />
          <Bulk label="Give to" disabled={!picked.length} onPick={v => bulk({ owner_id: v === 'none' ? null : v })} options={[...members.map(m => [m.user_id, m.display_name]), ['none', 'No owner']]} />
          <Bulk label="Set stage" disabled={!picked.length} onPick={v => bulk({ stage: v })} options={STAGES} />
        </div>
      )}

      {view === 'dashboard' ? (
        <TaskDashboard tasks={tasks} sections={sections} areas={shownAreas} members={members} showArea={!areaId} />
      ) : tasks.length === 0 && view !== 'calendar' && (filtering || !groups.length) ? (
        <p style={{ fontSize: 13, fontStyle: 'italic', padding: '10px 0' }}>{filtering ? 'Nothing matches those filters.' : 'No tasks yet.'}</p>
      ) : view === 'board' ? (
        <Board groups={groups} areaOf={areaOf} members={members} waitingOn={waitingOn} showArea={!areaId} byStage={by === 'stage'} onEdit={onEdit} onAdd={patch => onAdd({ ...newTask, ...patch })}
          onMove={(task, patch) => onPatch([task.id], patch)} />
      ) : view === 'calendar' ? (
        <TaskCalendar tasks={tasks} areaOf={areaOf} onAdd={patch => onAdd({ ...newTask, ...patch })} onPatch={onPatch}
          row={i => <TaskRow key={i.id} item={i} area={areaOf(i)} members={members} pulled={pulled} showArea={!areaId} waitingOn={waitingOn(i)} onToggle={onToggle} onEdit={onEdit} onPull={onPull} />} />
      ) : view === 'timeline' ? (
        <Timeline tasks={tasks} allItems={items} blockers={blockers} areaOf={areaOf} onEdit={onEdit} />
      ) : groups.map(g => {
        const isClosed = closed.includes(g.key)
        const siblings = g.section ? sections.filter(s => s.area_id === g.section.area_id) : []
        const at = g.section ? siblings.findIndex(s => s.id === g.section.id) : -1
        return (
          <div key={g.key} style={{ marginBottom: 14 }}>
            {g.name && (
              <div className="flex items-center gap-1 business-group" style={{ borderBottom: `2px solid ${g.color || 'var(--border-light)'}`, padding: '6px 0' }}>
                <button className="flex items-center gap-2" aria-expanded={!isClosed} onClick={() => toggleClosed(g.key)} style={{ background: 'none', flex: 1, minWidth: 0, textAlign: 'left', color: 'var(--text)', fontSize: 14, fontWeight: 600, padding: 0 }}>
                  {isClosed ? <ChevronRight size={14} /> : <ChevronDown size={14} />} {g.name} <span style={{ color: 'var(--text-3)', fontWeight: 400, fontSize: 12 }}>{g.tasks.filter(t => !t.done).length}</span>
                </button>
                {g.section && <>
                  <button className="btn-icon" disabled={at === 0} style={{ opacity: at === 0 ? 0.3 : 1 }} aria-label={`Move ${g.section.name} up`} onClick={() => onSections.move(g.section, -1)}><ArrowUp size={12} /></button>
                  <button className="btn-icon" disabled={at === siblings.length - 1} style={{ opacity: at === siblings.length - 1 ? 0.3 : 1 }} aria-label={`Move ${g.section.name} down`} onClick={() => onSections.move(g.section, 1)}><ArrowDown size={12} /></button>
                  <button className="btn-icon" aria-label={`Rename ${g.section.name}`} onClick={() => onSections.rename(g.section)}><Pencil size={12} /></button>
                  <button className="btn-icon" aria-label={`Delete section ${g.section.name}`} onClick={() => onSections.remove(g.section)}><Trash2 size={12} /></button>
                </>}
                {g.patch && <button className="btn-icon" aria-label={`Add a task to ${g.name}`} onClick={() => onAdd({ ...newTask, ...g.patch })}><Plus size={14} /></button>}
              </div>
            )}
            {!isClosed && g.tasks.slice(0, showDone ? undefined : DONE_SHOWN).map(i => (
              <TaskRow key={i.id} item={i} area={areaOf(i)} members={members} pulled={pulled} showArea={!areaId && by !== 'section'} waitingOn={waitingOn(i)}
                onToggle={onToggle} onEdit={onEdit} onPull={onPull} onPriority={(t, p) => onPatch([t.id], { priority_level: p })}
                selected={picked.includes(i.id)} onSelect={selecting ? pick : undefined} />
            ))}
            {!isClosed && g.tasks.length === 0 && <p style={{ fontSize: 12, color: 'var(--text-3)', padding: '8px 0' }}>Nothing open here.</p>}
          </div>
        )
      })}
      <Glossary />
    </section>
  )
}

function Pick({ label, value, onChange, options }) {
  return (
    <label><span>{label}</span>
      <select value={value} onChange={e => onChange(e.target.value)}>{options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select>
    </label>
  )
}

function Bulk({ label, options, onPick, disabled }) {
  return (
    <select value="" disabled={disabled} aria-label={label} onChange={e => e.target.value && onPick(e.target.value)} style={{ width: 'auto', fontSize: 12, padding: '5px 8px' }}>
      <option value="">{label}</option>
      {options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
    </select>
  )
}
