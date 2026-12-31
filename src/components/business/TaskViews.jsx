import { useState } from 'react'
import { List, Columns3, GanttChart, Plus, ChartNoAxesColumn, ChevronDown, ChevronRight, CheckSquare, CalendarDays, SlidersHorizontal, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import Glossary from './Glossary'
import Lists from './Lists'
import ProjectLook from './ProjectLook'
import { AddSection, MoreButton, SectionMenu, SectionName } from './Sections'
import { EVERYTHING, listsIn } from '../../lib/businessLists'
import { involves, isPressing, dueState, SORTS, GROUP_OPTIONS, STAGES, buildGroups, openBlockers, paths, projectColour } from '../../lib/business'
import { PRIORITY_LEVELS, PRIORITY_LABELS } from '../../lib/constants'
import TaskRow from './TaskRow'
import Board from './Board'
import Timeline from './Timeline'
import TaskCalendar from './TaskCalendar'
import TaskDashboard from './TaskDashboard'

const VIEWS = [['list', 'List', List], ['board', 'Board', Columns3], ['calendar', 'Calendar', CalendarDays], ['timeline', 'Timeline', GanttChart], ['dashboard', 'Dashboard', ChartNoAxesColumn]]
const DEFAULTS = { view: 'list', group: 'section', sort: 'due', columns: 'section' }
const DONE_SHOWN = 60
const SAVED = 'business-task-views'
const NO_FILTERS = { quick: '', project: '', owner: '', priority: '', label: '', text: '' }
const QUICK = [['', 'All'], ['mine', 'Mine'], ['pressing', 'Pressing'], ['overdue', 'Overdue'], ['waiting', 'Waiting'], ['unowned', 'No owner']]
const loadViews = () => { try { return JSON.parse(localStorage.getItem(SAVED) || '[]') } catch { return [] } }

// Everything together is grouped by business to start with; one business, by section.
const keyFor = one => (one ? 'business-tasks' : 'business-tasks-all')
function saved(one) {
  const base = one ? DEFAULTS : { ...DEFAULTS, group: 'area' }
  try { return { ...base, ...JSON.parse(localStorage.getItem(keyFor(one)) || '{}') } } catch { return base }
}

// Give it a project to show only that project's tasks.
export default function TaskViews({ items, blockers, sections, projects, project, areas, members, userId, quick, pulled, areaId, onAdd, onEdit, onToggle, onPull, onPatch, onSections, onTemplates, onNewProject, onLook, onDuplicate, onFollowUp }) {
  const [prefs, setPrefs] = useState(() => saved(areaId || project))
  const [filters, setFilters] = useState(() => (members.some(m => m.user_id === quick) ? { ...NO_FILTERS, owner: quick } : { ...NO_FILTERS, quick: quick || '' }))
  const [views, setViews] = useState(loadViews)
  const [showFilters, setShowFilters] = useState(false)
  const [closed, setClosed] = useState([])
  const listKey = `business-list-${areaId}`
  const [wantedList, setWantedList] = useState(() => { if (quick) return EVERYTHING; try { return localStorage.getItem(listKey) } catch { return null } })
  const [showDone, setShowDone] = useState(false)
  const [selecting, setSelecting] = useState(false)
  const [picked, setPicked] = useState([])
  const [changing, setChanging] = useState(null) // { id, name } for the section whose menu or name is open
  const pref = (k, v) => setPrefs(p => {
    const next = { ...p, [k]: v }
    try { localStorage.setItem(keyFor(areaId || project), JSON.stringify(next)) } catch { /* private browsing */ }
    return next
  })
  const filter = (k, v) => setFilters(f => ({ ...f, [k]: v }))

  const inPlace = items.filter(i => i.kind === 'task' && (project ? i.project_id === project.id : !areaId || i.area_id === areaId))
  // Inside a business you work in one list at a time. It opens where you left it.
  const lists = areaId && !project ? listsIn(areaId, inPlace, projects, sections) : []
  const list = wantedList === EVERYTHING ? null : lists.find(l => l.key === wantedList) || lists.find(l => l.open) || lists[0]
  function openList(key) {
    setWantedList(key); setPicked([]); setFilters(NO_FILTERS)
    try { localStorage.setItem(listKey, key) } catch { /* private browsing */ }
  }
  const all = list ? list.tasks : inPlace
  const newTask = project ? { area_id: project.area_id, project_id: project.id } : { area_id: areaId, ...list?.add }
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
  // A section belongs to the project it's made in, or to the business. One section on
  // its own has no sections inside it, so its board shows stages.
  const inProject = project || list?.project, oneSection = !!list && !inProject
  const home = inProject ? { area_id: inProject.area_id, project_id: inProject.id } : areaId ? { area_id: areaId } : null
  const wanted = view === 'board' ? (oneSection && prefs.columns === 'section' ? 'stage' : prefs.columns) : prefs.group
  function columns(v) { if (v === 'section' && oneSection) openList(EVERYTHING); pref('columns', v) }
  const by = project && wanted === 'project' ? 'section' : wanted
  const shownAreas = areaId ? areas.filter(a => a.id === areaId) : areas
  const here = inProject ? sections.filter(s => s.project_id === inProject.id || all.some(t => t.section_id === s.id))
    : sections.map(s => (s.project_id ? { ...s, label: `${s.name} (${projects.find(p => p.id === s.project_id)?.name || 'a project'})` } : s))
  const ctx = { sections: here, projects, areas: shownAreas, members, showArea: !areaId && !project }
  const areaOf = i => areas.find(a => a.id === i.area_id)
  // A task takes its project's colour. The project is named only where tasks from others are mixed in.
  const itsProject = t => projects.find(p => p.id === t.project_id), colourOf = t => projectColour(itsProject(t), areaOf(t)), projectOf = t => (inProject || by === 'project' ? null : itsProject(t))
  const waitingOn = i => openBlockers(i, blockers, items)
  const compare = SORTS[prefs.sort][1]
  const doneLast = (a, b) => a.done - b.done || (a.done ? ((a.done_at || '') < (b.done_at || '') ? 1 : -1) : compare(a, b))
  const visible = view === 'list' && !showDone && by !== 'stage' ? tasks.filter(t => !t.done) : tasks
  const every = buildGroups(by, visible, ctx).map(g => ({ ...g, tasks: [...g.tasks].sort(doneLast) }))
  const groups = every
    // Hide empty catch-alls, and empty groups while filtering. Empty sections and stages stay, so they can be filled.
    .filter(g => g.tasks.length > 0 || (by === 'stage' && view === 'board') || (!g.optional && !filtering && !oneSection && (by === 'section' || (by === 'stage' && !inProject))))
  if (!groups.length && by === 'section' && home && !filtering && !oneSection) groups.push(...every)
  // One list with one section in it doesn't need that heading repeated.
  if (list && by === 'section' && groups.length === 1 && (oneSection || !groups[0].section)) groups[0] = { ...groups[0], name: '' }
  const doneCount = tasks.filter(t => t.done).length

  const addSection = async name => {
    const id = await onSections.add(home.area_id, name, home.project_id)
    if (id && oneSection) openList(`s-${id}`)
    return id
  }
  const canChange = s => s && !!home && onSections
  const removeSection = async s => { setChanging(null); if (await onSections.remove(s, true) && list?.section?.id === s.id) openList(EVERYTHING) }
  const menuFor = (s, siblings) => {
    if (changing?.id !== s.id || changing.name) return null
    const ids = siblings.map(x => x.id), i = ids.indexOf(s.id), swap = by => () => { const next = [...ids]; next.splice(i + by, 0, next.splice(i, 1)[0]); onSections.arrange(s.area_id, next) }
    return <SectionMenu section={s} back={i > 0 && swap(-1)} on={i < ids.length - 1 && swap(1)} onRename={() => setChanging({ id: s.id, name: true })} onRemove={() => removeSection(s)} />
  }
  const more = s => <MoreButton name={s.name} open={changing?.id === s.id && !changing.name} onClick={() => setChanging(changing?.id === s.id ? null : { id: s.id })} />
  const naming = s => changing?.id === s.id && changing.name && <SectionName section={s} onRename={onSections.rename} onClose={() => setChanging(null)} />

  const give = (task, owner_id) => onPatch([task.id], { owner_id })
  const toggleClosed = key => setClosed(c => (c.includes(key) ? c.filter(k => k !== key) : [...c, key]))
  const pick = id => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]))
  async function bulk(patch) {
    if (await onPatch(picked, patch)) { setPicked([]); setSelecting(false) }
  }

  const page = (
    <section className="card" aria-label="Tasks" style={{ minWidth: 0 }}>
      {list && <div className="business-list-name">{(list.section && naming(list.section)) || <>{list.project && <ProjectLook key={list.key} project={list.project} area={areaOf(list.project)} onPick={onLook} />}<h2>{list.name}</h2></>}{list.section && more(list.section)}{list.project && <Link to={paths.project(list.project)} className="business-more">Project page <ChevronRight size={13} /></Link>}</div>}
      {list?.section && menuFor(list.section, lists.filter(l => l.section).map(l => l.section))}
      <div className="flex items-center gap-2 wrap mb-3">
        <div className="business-views" role="group" aria-label="View">
          {VIEWS.map(([id, label, Icon]) => <button key={id} aria-pressed={view === id} onClick={() => pref('view', id)}><Icon size={14} /> {label}</button>)}
        </div>
        <button className="btn btn-sm btn-ghost" aria-expanded={showFilters} onClick={() => setShowFilters(v => !v)}><SlidersHorizontal size={13} /> Group and filter{Object.entries(filters).some(([k, v]) => k !== 'quick' && v) ? ' (on)' : ''}</button>
        {areaId && <button className="btn btn-sm btn-ghost" onClick={() => onTemplates(areaId)}>Templates</button>}
        <button className="btn btn-sm btn-business" onClick={() => onAdd(newTask)}><Plus size={13} /> Task</button>
      </div>

      <div className="flex items-center gap-1 wrap mb-3" role="group" aria-label="Quick views">
        {QUICK.map(([id, name]) => <button key={id} className="business-chip" aria-pressed={filters.quick === id} onClick={() => filter('quick', id)}>{name}</button>)}
        {!project && views.filter(v => (v.areaId || null) === (areaId || null)).map(v => (
          <span key={v.name} className="flex items-center"><button className="business-chip" onClick={() => { setPrefs({ ...DEFAULTS, ...v.prefs }); setFilters({ ...NO_FILTERS, ...v.filters }) }}>{v.name}</button>
            <button className="btn-icon" style={{ padding: 3 }} aria-label={`Delete view ${v.name}`} onClick={() => keepViews(views.filter(x => x !== v))}><X size={10} /></button></span>
        ))}
        {filtering && <button className="btn btn-xs btn-ghost" onClick={() => setFilters(NO_FILTERS)}>Clear</button>}
        {view === 'board' && <span className="flex items-center gap-1 wrap business-list-tools" role="group" aria-label="Columns">{[['section', 'Sections'], ['stage', 'Stages']].map(([id, name]) => <button key={id} aria-pressed={by === id} onClick={() => columns(id)}>{name}</button>)}</span>}
        {view === 'list' && <span className="flex items-center gap-1 wrap business-list-tools">
          <button aria-pressed={selecting} onClick={() => { setSelecting(v => !v); setPicked([]) }}><CheckSquare size={12} /> {selecting ? 'Stop selecting' : 'Select several'}</button>
          {doneCount > 0 && by !== 'stage' && <button aria-pressed={showDone} onClick={() => setShowDone(v => !v)}>{showDone ? 'Hide' : 'Show'} done ({doneCount})</button>}
        </span>}
      </div>

      {showFilters && <div className="business-filters mb-3">
        {(view === 'list' || view === 'board') && (
          <Pick label={view === 'board' ? 'Columns' : 'Group by'} value={by} onChange={v => (view === 'board' ? columns(v) : pref('group', v))}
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
        <TaskDashboard tasks={tasks} sections={sections} areas={shownAreas} members={members} showArea={!areaId && !project} />
      ) : tasks.length === 0 && view !== 'calendar' && (filtering || !groups.length || (view === 'list' && !groups.some(g => g.section))) ? <>
        <p style={{ fontSize: 13, fontStyle: 'italic', padding: '10px 0' }}>{filtering ? 'Nothing matches those filters.' : 'No tasks yet.'}</p>
        {!filtering && view === 'list' && by === 'section' && home && <AddSection onAdd={addSection} />}
      </> : view === 'board' ? (
        <Board groups={groups} areaOf={areaOf} colourOf={colourOf} projectOf={projectOf} members={members} waitingOn={waitingOn} showArea={!areaId && !project} byStage={by === 'stage'} onEdit={onEdit} onAdd={patch => onAdd({ ...newTask, ...patch })}
          onMove={(task, patch) => onPatch([task.id], patch)} onSections={by === 'section' && home ? { ...onSections, remove: removeSection } : null} onAddSection={by === 'section' && home ? addSection : null}
          onToggle={onToggle} onDuplicate={onDuplicate} onFollowUp={onFollowUp} />
      ) : view === 'calendar' ? (
        <TaskCalendar tasks={tasks} colourOf={colourOf} onAdd={patch => onAdd({ ...newTask, ...patch })} onPatch={onPatch}
          row={i => <TaskRow key={i.id} item={i} project={projectOf(i)} colour={colourOf(i)} area={areaOf(i)} members={members} pulled={pulled} showArea={!areaId && !project} waitingOn={waitingOn(i)} onToggle={onToggle} onEdit={onEdit} onPull={onPull} onGive={give} onDuplicate={onDuplicate} onFollowUp={onFollowUp} />} />
      ) : view === 'timeline' ? (
        <Timeline tasks={tasks} allItems={items} blockers={blockers} colourOf={colourOf} onEdit={onEdit} />
      ) : <div className="business-table">
        <div className="business-thead" aria-hidden="true"><span /><span>Task</span><span>Who</span><span>Due</span><span>Priority</span><span>Labels</span><span /></div>
        {groups.map(g => {
        const isClosed = closed.includes(g.key)
        return (
          <div key={g.key} className={`business-group-box ${g.tasks.length ? '' : 'empty'} ${g.name ? '' : 'plain'}`}>
            {g.name && (
              <div className="flex items-center gap-1 business-group">
                {(g.section && naming(g.section)) || <button className="flex items-center gap-2" aria-expanded={!isClosed} onClick={() => toggleClosed(g.key)} >
                  {isClosed ? <ChevronRight size={14} /> : <ChevronDown size={14} />} {g.color && by !== 'section' && <i className="business-dot" style={{ background: g.color }} />} {g.name} <span>{g.tasks.filter(t => !t.done).length}</span>
                </button>}
                {canChange(g.section) && more(g.section)}
                {g.patch && <button className="btn-icon" aria-label={`Add a task to ${g.name}`} onClick={() => onAdd({ ...newTask, ...g.patch })}><Plus size={14} /></button>}
              </div>
            )}
            {canChange(g.section) && menuFor(g.section, groups.filter(x => x.section).map(x => x.section))}
            {!isClosed && g.tasks.slice(0, showDone ? undefined : DONE_SHOWN).map(i => (
              <TaskRow key={i.id} item={i} project={projectOf(i)} colour={colourOf(i)} area={areaOf(i)} members={members} pulled={pulled} showArea={!areaId && !project && !['section', 'area'].includes(by)} waitingOn={waitingOn(i)}
                onToggle={onToggle} onEdit={onEdit} onPull={onPull} onGive={give} onPriority={(t, p) => onPatch([t.id], { priority_level: p })} onDuplicate={onDuplicate} onFollowUp={onFollowUp}
                selected={picked.includes(i.id)} onSelect={selecting ? pick : undefined} />
            ))}
          </div>
        )
        })}
        {by === 'section' && home && <AddSection onAdd={addSection} />}
      </div>}
      <Glossary />
    </section>
  )
  if (!lists.length) return page
  return <div className="business-with-lists"><Lists lists={lists} chosen={list?.key || EVERYTHING} total={inPlace.filter(t => !t.done).length} onChoose={openList} onNew={onNewProject} area={areas.find(a => a.id === areaId)} onAddSection={async name => { const id = await onSections.add(areaId, name); if (id) openList(`s-${id}`); return id }} />{page}</div>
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
