import { useState, useEffect, useCallback, useRef } from 'react'
import { Navigate, Link, NavLink, useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { format, startOfWeek, addDays, parseISO } from 'date-fns'
import { Plus, Settings, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { useBusinessSpaces, reloadSpaces } from '../hooks/useBusinessSpaces'
import { areaStyle, byUrgency, openBlockers, sourceValue } from '../lib/business'
import { syncSource } from '../lib/businessSync'
import { pullBusinessItem, loadPulledIds } from '../lib/businessPull'
import Overview from '../components/business/Overview'
import TodayView from '../components/business/TodayView'
import ReviewView from '../components/business/ReviewView'
import OutcomesPanel from '../components/business/OutcomesPanel'
import SourcePanel from '../components/business/SourcePanel'
import ImportModal from '../components/business/ImportModal'
import AreaDetail from '../components/business/AreaDetail'
import MoneyPanel from '../components/business/MoneyPanel'
import TaskRow from '../components/business/TaskRow'
import TaskViews from '../components/business/TaskViews'
import ItemModal from '../components/business/ItemModal'
import ProjectModal from '../components/business/ProjectModal'
import ProjectCards from '../components/business/ProjectCards'
import ProjectHeader from '../components/business/ProjectHeader'
import NotesView from '../components/business/NotesView'
import DocsView from '../components/business/DocsView'
import TemplatesModal from '../components/business/TemplatesModal'
import SpaceSettings from '../components/business/SpaceSettings'
import StartSpace from '../components/business/StartSpace'

const LAST_SPACE = 'business-space'
const lastSpace = () => { try { return localStorage.getItem(LAST_SPACE) } catch { return null } }

// Picks which business space to show; everything else is in SpaceView.
export default function BusinessPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { spaces, loading, error } = useBusinessSpaces()
  const [chosen, setChosen] = useState(lastSpace)
  const [starting, setStarting] = useState(false)

  function choose(id) {
    setChosen(id)
    setStarting(false)
    try { localStorage.setItem(LAST_SPACE, id) } catch { /* private browsing */ }
    navigate('/business')
  }

  if (loading) return <p style={{ textAlign: 'center', padding: 40 }}>Loading…</p>
  if (error) return <p role="alert" className="card">Couldn't load your business spaces. Refresh to try again.</p>
  const space = spaces.find(s => s.id === chosen) || spaces[0]
  if (!space || starting) {
    return (
      <div>
        <div className="page-header header-business"><h1>Business</h1></div>
        <StartSpace
          defaultName={user.user_metadata?.full_name?.split(' ')[0] || ''}
          onCreated={async id => { await reloadSpaces(user.id); choose(id) }}
          onCancel={space ? () => setStarting(false) : null}
        />
      </div>
    )
  }
  return <SpaceView key={space.id} space={space} spaces={spaces} onSwitch={choose} onNewSpace={() => setStarting(true)} />
}

const planDates = () => ({
  today: format(new Date(), 'yyyy-MM-dd'),
  week: format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd'),
})

const LOG_DAYS = 60
const SYNC_AFTER = 60 * 60 * 1000 // re-read a linked sheet once an hour while someone's looking
const EMPTY = { areas: [], sections: [], projects: [], items: [], blockers: [], numbers: [], months: [], templates: [], goals: [], checklists: [], entries: [], logs: [], sources: [], outcomes: [], outcomeWeeks: [], meetings: [], dumps: [] }

// /business is the overview, PAGES are the shared sections, /business/:areaId one area in full.
const PAGES = { today: 'Today', tasks: 'Tasks', projects: 'Projects', notes: 'Ideas & meetings', docs: 'Docs', review: 'Weekly review' }
function SpaceView({ space, spaces, onSwitch, onNewSpace }) {
  const { user } = useAuth()
  const { areaId } = useParams()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const members = space.members
  const [data, setData] = useState(EMPTY)
  const [pulled, setPulled] = useState({ today: [], week: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [modal, setModal] = useState(null)
  const [projectModal, setProjectModal] = useState(null)
  const [templatesFor, setTemplatesFor] = useState(null)
  const [settings, setSettings] = useState(false)
  const [importing, setImporting] = useState(false)
  const [notice, setNotice] = useState(null) // { text, undo }
  const [retry, setRetry] = useState(null)
  const synced = useRef([])
  const patchData = (key, fn) => setData(prev => ({ ...prev, [key]: fn(prev[key]) }))

  const load = useCallback(async () => {
    const dates = planDates()
    const from = (table, order) => supabase.from(table).select('*').eq('space_id', space.id).order(order)
    const [areas, items, blockers, numbers, months, templates, sections, projects, checklists, entries, logs, sources, outcomes, outcomeWeeks, meetings, dumps, goals, today, week] = await Promise.all([
      from('business_areas', 'sort_order'), from('business_items', 'created_at'), from('business_blockers', 'item_id'),
      from('business_numbers', 'sort_order'), from('business_months', 'month'), from('business_templates', 'name'), from('business_sections', 'sort_order'), from('business_projects', 'created_at'),
      from('business_checklists', 'created_at'), from('business_checklist_items', 'sort_order'), from('business_checklist_log', 'for_date').gte('for_date', format(addDays(new Date(), -LOG_DAYS), 'yyyy-MM-dd')),
      from('business_sources', 'created_at'), from('business_outcomes', 'sort_order'), from('business_outcome_weeks', 'week_start'),
      from('business_meetings', 'held_on'), from('business_dumps', 'created_at').is('sorted_at', null),
      supabase.from('goals').select('id, user_id, primary_goal, level, quarter, year, tracking_type, metric_start, metric_current, metric_target, metric_unit').eq('category', 'Business').in('user_id', space.members.map(m => m.user_id)),
      loadPulledIds({ to: 'today', date: dates.today, userId: user.id }),
      loadPulledIds({ to: 'week', date: dates.week, userId: user.id }),
    ])
    const failed = [areas, items, blockers, numbers, months, templates, sections, projects, checklists, entries, logs, sources, outcomes, outcomeWeeks, meetings, dumps].find(r => r.error)
    setError(failed ? `Couldn't load everything: ${failed.error.message}` : '')
    if (!failed) {
      setData({
        checklists: checklists.data, entries: entries.data, logs: logs.data, sources: sources.data, outcomes: outcomes.data, outcomeWeeks: outcomeWeeks.data, meetings: meetings.data, dumps: dumps.data,
        areas: areas.data, sections: sections.data, projects: projects.data, items: items.data, blockers: blockers.data, numbers: numbers.data.map(n => (n.source_id ? { ...n, value: String(sourceValue(sources.data.find(x => x.id === n.source_id), n.source_metric) ?? n.value) } : n)), months: months.data, templates: templates.data, goals: goals.data || [] })
      setPulled({ today, week })
    }
    setLoading(false)
  }, [space, user.id])

  // Load, then refresh when the tab is reopened so other people's changes show up.
  useEffect(() => {
    load() // eslint-disable-line react-hooks/set-state-in-effect
    const onVisible = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [load])

  // Keep linked sheets fresh without anyone pressing a button. A failure shows
  // on the sheet itself, next to the last figures that did load.
  const sources = data.sources
  useEffect(() => {
    const old = sources.filter(s => !synced.current.includes(s.id) && Date.now() - new Date(s.last_synced_at || 0) > SYNC_AFTER)
    if (!old.length) return
    synced.current.push(...old.map(s => s.id))
    Promise.all(old.map(s => syncSource(s.id))).then(out => { if (out.some(o => o.source)) load() })
  }, [sources, load])

  // On phones the tabs scroll sideways, so bring the open one into view.
  useEffect(() => {
    if (!loading) document.querySelector('.business-tabs .active')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [areaId, loading])

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 8000)
    return () => clearTimeout(t)
  }, [notice])

  const { areas, sections, projects, items, blockers, numbers, months, templates, outcomes, outcomeWeeks } = data
  if (loading) return <p style={{ textAlign: 'center', padding: 40 }}>Loading…</p>
  const page = PAGES[areaId]
  const project = areaId === 'projects' ? projects.find(p => p.id === params.get('id')) : null
  const area = areas.find(a => a.id === areaId)
  if (areaId && !page && !area) return <Navigate to="/business" replace />

  const nameOf = id => members.find(m => m.user_id === id)?.display_name
  const fail = (message, again) => { setError(message); setRetry(() => again || null) }

  async function notify(userIds, type, title, body, sourceId) {
    const others = [...new Set(userIds)].filter(id => id && id !== user.id)
    if (!others.length) return
    const { data: { session } } = await supabase.auth.getSession()
    others.forEach(to => fetch('/api/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` },
      body: JSON.stringify({ to_user_id: to, type, title, body, link: '/business/tasks', source_id: sourceId, space_id: space.id }),
    }).catch(() => {})) // it's saved either way
  }

  async function saveItem(values, blockedBy) {
    const before = modal
    const query = before.id
      ? supabase.from('business_items').update(values).eq('id', before.id)
      : supabase.from('business_items').insert({ ...values, space_id: space.id, meeting_id: before.meeting_id || null, created_by: user.id })
    const { data: saved, error: err } = await query.select().single()
    if (err) return `Couldn't save: ${err.message}`
    if (before.dump_id) await supabase.from('business_dumps').update({ sorted_at: new Date().toISOString() }).eq('id', before.dump_id)
    const old = blockers.filter(b => b.item_id === saved.id).map(b => b.blocked_by)
    const add = blockedBy.filter(id => !old.includes(id)), drop = old.filter(id => !blockedBy.includes(id))
    const results = await Promise.all([
      add.length && supabase.from('business_blockers').insert(add.map(id => ({ space_id: space.id, item_id: saved.id, blocked_by: id }))),
      drop.length && supabase.from('business_blockers').delete().eq('item_id', saved.id).in('blocked_by', drop),
    ])
    if (saved.owner_id && saved.owner_id !== before.owner_id) {
      notify([saved.owner_id], 'business_task', `${nameOf(user.id)} gave you a task in ${space.name}`, saved.title, `business_task:${saved.id}:${saved.owner_id}`)
    }
    setModal(null)
    await load()
    const failed = results.find(r => r && r.error)
    if (failed) setError(`Saved, but couldn't link the tasks: ${failed.error.message}`)
    return null
  }

  async function deleteItem() {
    if (!confirm('Delete this for everyone in the space?')) return
    const { error: err } = await supabase.from('business_items').delete().eq('id', modal.id)
    if (err) { setError(`Couldn't delete: ${err.message}`); return }
    setModal(null)
    load()
  }

  // Change the same thing on one or several tasks.
  async function patchTasks(ids, patch) {
    const before = items.filter(i => ids.includes(i.id))
    patchData('items', list => list.map(i => ids.includes(i.id) ? { ...i, ...patch, ...(patch.stage ? { done: patch.stage === 'done' } : {}) } : i))
    const { error: err } = await supabase.from('business_items').update(patch).in('id', ids)
    if (err) { await load(); fail(`That change didn't save, so it's been put back: ${err.message}`, () => patchTasks(ids, patch)); return false }
    fail('')
    if ('due_date' in patch) {
      const [one] = before
      setNotice({
        text: `${before.length === 1 ? `“${one.title}”` : `${before.length} tasks`} ${patch.due_date ? `moved to ${format(parseISO(patch.due_date), 'EEE d MMM')}` : 'no longer has a date'}`,
        undo: before.length === 1 ? () => patchTasks(ids, { due_date: one.due_date, start_date: one.start_date }) : null,
      })
    }
    if (patch.owner_id && patch.owner_id !== user.id) {
      const given = before.filter(i => i.owner_id !== patch.owner_id)
      if (given.length) notify([patch.owner_id], 'business_task', `${nameOf(user.id)} gave you ${given.length === 1 ? 'a task' : `${given.length} tasks`} in ${space.name}`, given.map(i => i.title).join(', ').slice(0, 140), `business_task:${given[0].id}:${patch.owner_id}:${given.length}`)
    }
    if (patch.stage) await load()
    return true
  }

  async function addSection(inArea) {
    const name = window.prompt('Name for the new section')?.trim()
    if (!name) return null
    const order = Math.max(-1, ...sections.filter(s => s.area_id === inArea).map(s => s.sort_order)) + 1
    const { data: made, error: err } = await supabase.from('business_sections').insert({ space_id: space.id, area_id: inArea, name, sort_order: order }).select().single()
    if (err) { setError(`Couldn't add the section: ${err.message}`); return null }
    patchData('sections', list => [...list, made])
    return made.id
  }
  async function renameSection(s) {
    const name = window.prompt('Section name', s.name)?.trim()
    if (!name || name === s.name) return
    const { error: err } = await supabase.from('business_sections').update({ name }).eq('id', s.id)
    if (err) { setError(`Couldn't rename it: ${err.message}`); return }
    patchData('sections', list => list.map(x => x.id === s.id ? { ...x, name } : x))
  }
  async function moveSection(s, dir) {
    const list = sections.filter(x => x.area_id === s.area_id)
    const at = list.findIndex(x => x.id === s.id)
    list.splice(at + dir, 0, list.splice(at, 1)[0])
    const results = await Promise.all(list.map((x, i) => (x.sort_order === i ? null : supabase.from('business_sections').update({ sort_order: i }).eq('id', x.id))))
    const failed = results.find(r => r?.error)
    if (failed) setError(`Couldn't move it: ${failed.error.message}`)
    await load()
  }
  async function removeSection(s) {
    if (!confirm(`Delete the ${s.name} section? Its tasks stay, without a section.`)) return
    const { error: err } = await supabase.from('business_sections').delete().eq('id', s.id)
    if (err) { setError(`Couldn't delete it: ${err.message}`); return }
    await load()
  }

  async function move(item, stage) {
    patchData('items', list => list.map(i => i.id === item.id ? { ...i, stage, done: stage === 'done' } : i))
    const { data: saved, error: err } = await supabase.from('business_items').update({ stage }).eq('id', item.id).select().single()
    if (err) { await load(); fail(`That didn't save, so it's been put back: ${err.message}`, () => move(item, stage)); return }
    fail('')
    if (saved.done && !item.repeats) setNotice({ text: `Done: ${item.title}`, undo: () => move(saved, item.stage === 'done' ? 'todo' : item.stage) })
    load() // checklists, repeats and day plans may have moved with it
  }
  const toggle = item => move(item, item.done ? 'todo' : 'done')

  async function pull(item, to) {
    const { error: err } = await pullBusinessItem(item, { to, date: planDates()[to], userId: user.id, spaceName: space.name })
    if (err) { setError(`Couldn't pull it in: ${err.message}`); return }
    setPulled(prev => ({ ...prev, [to]: [...prev[to], item.id] }))
  }

  async function unpull(item) {
    const { error: err } = await supabase.from('daily_todos').delete().eq('user_id', user.id).eq('business_item_id', item.id).eq('date', planDates().today).eq('complete', false)
    if (err) { fail(`Couldn't take it off: ${err.message}`, () => unpull(item)); return }
    setPulled(prev => ({ ...prev, today: prev.today.filter(id => id !== item.id) }))
  }

  async function linkSheet(doc, sheet_id) {
    const { data: made, error: err } = await supabase.from('business_sources').insert({ space_id: space.id, area_id: doc.area_id, name: doc.title, url: doc.url, sheet_id }).select().single()
    if (err) { fail(`Couldn't link it: ${err.message}`); return }
    synced.current.push(made.id)
    await syncSource(made.id)
    await load()
  }
  async function unlinkSheet(source) {
    if (!confirm('Stop reading this sheet? The sheet itself is not touched.')) return
    const { error: err } = await supabase.from('business_sources').delete().eq('id', source.id)
    if (err) fail(`Couldn't unlink it: ${err.message}`)
    await load()
  }
  async function stepProject(p, workflow_stage) {
    const { data: saved, error: err } = await supabase.from('business_projects').update({ workflow_stage }).eq('id', p.id).select().single()
    if (err) { fail(`Couldn't move it: ${err.message}`, () => stepProject(p, workflow_stage)); return }
    patchData('projects', list => list.map(x => (x.id === saved.id ? saved : x)))
  }

  async function saveStatus(id, values) {
    const { data: saved, error: err } = await supabase.from('business_areas')
      .update({ ...values, updated_by: user.id, updated_at: new Date().toISOString() }).eq('id', id).select().single()
    if (err) { setError(`Couldn't save: ${err.message}`); return false }
    patchData('areas', list => list.map(a => a.id === id ? saved : a))
    return true
  }

  async function saveNumbers(id, rows) {
    const current = numbers.filter(n => n.area_id === id)
    const kept = rows.map(r => ({ ...r, label: r.label.trim(), value: r.value.trim() })).filter(r => r.label && r.value)
    const removed = current.filter(n => !n.source_id && !kept.some(r => r.id === n.id))
    const changed = kept.map((r, idx) => ({ ...r, idx, old: current.find(n => n.id === r.id) }))
      .filter(r => !r.old || r.old.label !== r.label || r.old.value !== r.value)
    const updated_at = new Date().toISOString()
    const results = await Promise.all([
      ...removed.map(n => supabase.from('business_numbers').delete().eq('id', n.id)),
      ...changed.map(r => r.id
        ? supabase.from('business_numbers').update({ label: r.label, value: r.value, updated_at }).eq('id', r.id)
        : supabase.from('business_numbers').insert({ space_id: space.id, area_id: id, label: r.label, value: r.value, sort_order: r.idx, updated_at })),
    ])
    const failed = results.find(r => r.error)
    if (removed.length || changed.length) await load()
    if (failed) { setError(`Couldn't save a number: ${failed.error.message}`); return false }
    return true
  }

  async function saveMonth(id, values) {
    const { data: saved, error: err } = await supabase.from('business_months')
      .upsert({ space_id: space.id, area_id: id, ...values, updated_at: new Date().toISOString() }, { onConflict: 'area_id,month' }).select().single()
    if (err) { setError(`Couldn't save: ${err.message}`); return false }
    patchData('months', list => [...list.filter(m => m.id !== saved.id), saved])
    return true
  }

  async function deleteMonth(row) {
    if (!confirm(`Delete ${format(parseISO(row.month), 'MMMM yyyy')}?`)) return
    const { error: err } = await supabase.from('business_months').delete().eq('id', row.id)
    if (err) { setError(`Couldn't delete: ${err.message}`); return }
    patchData('months', list => list.filter(m => m.id !== row.id))
  }

  async function applyTemplate(template, { label, start }) {
    const dayOf = t => format(addDays(parseISO(start), t.day || 0), 'yyyy-MM-dd')
    const { data: made, error: projectErr } = await supabase.from('business_projects').insert({
      space_id: space.id, area_id: templatesFor.id, name: label, start_date: start, due_date: template.tasks.map(dayOf).concat(start).sort().at(-1), created_by: user.id,
    }).select().single()
    if (projectErr) return `Couldn't add them: ${projectErr.message}`
    const { error: err } = await supabase.from('business_items').insert(template.tasks.map(t => ({
      space_id: space.id, area_id: templatesFor.id, title: t.title, detail: t.detail || null, project_id: made.id,
      due_date: dayOf(t), created_by: user.id,
    })))
    if (err) {
      await supabase.from('business_projects').delete().eq('id', made.id) // no empty project left behind
      return `Couldn't add them: ${err.message}`
    }
    await load()
    navigate(`/business/projects?id=${made.id}`)
    return null
  }
  async function saveProject(values) {
    const before = projectModal
    const query = before.id
      ? supabase.from('business_projects').update(values).eq('id', before.id)
      : supabase.from('business_projects').insert({ ...values, space_id: space.id, created_by: user.id })
    const { data: made, error: err } = await query.select().single()
    if (err) return `Couldn't save: ${err.message}`
    setProjectModal(null)
    patchData('projects', list => (before.id ? list.map(p => p.id === made.id ? made : p) : [...list, made]))
    if (!before.id) navigate(`/business/projects?id=${made.id}`)
    return null
  }
  async function deleteProject() {
    if (!confirm('Delete this project for everyone? Its tasks and links stay.')) return
    const { error: err } = await supabase.from('business_projects').delete().eq('id', projectModal.id)
    if (err) { setError(`Couldn't delete it: ${err.message}`); return }
    setProjectModal(null)
    navigate('/business/projects')
    await load()
  }
  async function saveTemplate({ id, name, tasks }) {
    const { error: err } = id
      ? await supabase.from('business_templates').update({ name, tasks }).eq('id', id)
      : await supabase.from('business_templates').insert({ space_id: space.id, name, tasks })
    if (err) return `Couldn't save: ${err.message}`
    await load()
    return null
  }
  async function deleteTemplate(t) {
    const { error: err } = await supabase.from('business_templates').delete().eq('id', t.id)
    if (err) return `Couldn't delete: ${err.message}`
    await load()
    return null
  }

  const add = (values = {}) => setModal({ space_id: space.id, kind: 'task', ...values, area_id: values.area_id || areas[0]?.id })
  const money = a => <MoneyPanel key={a.id} area={a} rows={months.filter(m => m.area_id === a.id)} onSave={v => saveMonth(a.id, v)} onDelete={deleteMonth} onSource={money_source => saveStatus(a.id, { money_source })} />
  const taskArea = areas.some(a => a.id === params.get('area')) ? params.get('area') : null
  const newProject = inArea => setProjectModal({ area_id: inArea || areas[0]?.id })
  const projectCards = (list, props) => <ProjectCards projects={list} items={items} areas={areas} members={members} onNew={() => newProject(props?.areaId)} {...props} />
  const taskViews = (
    <TaskViews
      key={project?.id || params.get('view') || 'all'} userId={user.id} quick={project ? '' : params.get('view')} project={project} projects={projects}
      items={items} blockers={blockers} sections={sections} areas={areas} members={members} pulled={pulled}
      areaId={project ? null : taskArea} onArea={id => navigate(id ? `/business/tasks?area=${id}` : '/business/tasks')}
      onAdd={add} onEdit={setModal} onToggle={toggle} onPull={pull} onPatch={patchTasks} onTemplates={id => setTemplatesFor(areas.find(a => a.id === id))}
      onSections={{ add: addSection, rename: renameSection, move: moveSection, remove: removeSection }}
    />
  )
  const nextTasks = a => {
    const open = items.filter(i => i.area_id === a.id && i.kind === 'task' && !i.done).sort(byUrgency)
    return (
      <section className="card" aria-label="Next up">
        <div className="flex items-center justify-between gap-2 mb-2">
          <h3>Next up</h3>
          <Link to={`/business/tasks?area=${a.id}`} style={{ fontSize: 13, color: areaStyle(a).color, textDecoration: 'none', fontWeight: 600 }}>All {open.length} tasks →</Link>
        </div>
        {open.length === 0 && <p style={{ fontSize: 13, fontStyle: 'italic' }}>Nothing lined up.</p>}
        {open.slice(0, 5).map(i => <TaskRow key={i.id} item={i} area={a} members={members} pulled={pulled} waitingOn={openBlockers(i, blockers, items)} onToggle={toggle} onEdit={setModal} onPull={pull} onPriority={(t, level) => patchTasks([t.id], { priority_level: level })} />)}
      </section>
    )
  }
  const blockedTasks = a => {
    const list = items.filter(i => i.area_id === a.id && i.kind === 'task' && !i.done && (i.stage === 'waiting' || openBlockers(i, blockers, items).length))
    if (!list.length) return null
    return (
      <section className="card" aria-label="Blocked">
        <h3 className="mb-2">Waiting on something</h3>
        {list.slice(0, 5).map(i => <TaskRow key={i.id} item={i} area={a} members={members} brief waitingOn={openBlockers(i, blockers, items)} onToggle={toggle} onEdit={setModal} />)}
        {list.length > 5 && <p style={{ fontSize: 12, marginTop: 6 }}>and {list.length - 5} more</p>}
      </section>
    )
  }
  const docOf = s => items.find(i => i.kind === 'link' && i.url?.includes(s.sheet_id))?.id
  const tab = ({ isActive }) => `tab-item ${isActive ? 'active' : ''}`

  return (
    <div style={{ '--section-tab-color': 'var(--business)' }}>
      <div className="page-header header-business">
        <div className="flex items-start justify-between gap-3">
          <div style={{ minWidth: 0 }}>
            <h1 style={area ? { color: areaStyle(area).color } : undefined}>{area ? area.name : page || 'Business'}</h1>
            <p>{space.name} · {members.map(m => m.display_name).join(' & ')}</p>
          </div>
          <div className="flex gap-2" style={{ flexShrink: 0 }}>
            <button className="btn btn-ghost btn-sm" onClick={() => setSettings(true)} aria-label="Space settings"><Settings size={14} /></button>
            <button className="btn btn-business btn-sm" onClick={() => add(project ? { area_id: project.area_id, project_id: project.id } : { area_id: area?.id || params.get('area'), kind: areaId === 'docs' ? 'link' : 'task' })} disabled={!areas.length}><Plus size={14} /> Add</button>
          </div>
        </div>
        {spaces.length > 1 && (
          <select value={space.id} onChange={e => onSwitch(e.target.value)} aria-label="Switch business" style={{ width: 'auto', fontSize: 12, padding: '5px 8px', marginTop: 10 }}>
            {spaces.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        )}
      </div>

      {error && (
        <div role="alert" className="card card-sm mb-4 flex items-center gap-3" style={{ color: 'var(--danger)', fontSize: 13 }}>
          <span style={{ flex: 1 }}>{error}</span>
          {retry && <button className="btn btn-sm btn-ghost" onClick={() => { fail(''); retry() }}>Try again</button>}
          <button className="btn-icon" aria-label="Dismiss" onClick={() => fail('')}><X size={13} /></button>
        </div>
      )}

      <nav className="tab-bar business-tabs" aria-label="Business sections">
        <NavLink to="/business" end className={tab} style={{ textDecoration: 'none' }}>Overview</NavLink>
        {Object.entries(PAGES).map(([id, name]) => <NavLink key={id} to={`/business/${id}`} className={tab} style={{ textDecoration: 'none' }}>{name}</NavLink>)}
      </nav>
      {area && (
        <nav className="flex items-center gap-1 wrap mb-4" aria-label="Areas">
          {areas.map(a => <NavLink key={a.id} to={`/business/${a.id}`} className="business-chip" style={({ isActive }) => ({ textDecoration: 'none', ...(isActive ? { background: areaStyle(a).tint, borderColor: areaStyle(a).color, color: 'var(--text)', fontWeight: 600 } : {}) })}>{a.name}</NavLink>)}
        </nav>
      )}

      {areaId === 'tasks' ? taskViews : areaId === 'today' ? (
        <TodayView space={space} userId={user.id} data={data} todayIds={pulled.today} onToggle={toggle} onEdit={setModal} onPull={pull} onUnpull={unpull} onChanged={load} onError={fail} />
      ) : areaId === 'review' ? (
        <ReviewView space={space} userId={user.id} data={data} onPatch={patchTasks} onEdit={setModal} onChanged={load} onError={fail} />
      ) : areaId === 'notes' ? (
        <NotesView space={space} userId={user.id} data={data} openId={params.get('id')} onAdd={add} onEdit={setModal} onToggle={toggle} onChanged={load} onError={fail} />
      ) : areaId === 'docs' ? (
        <DocsView links={items.filter(i => i.kind === 'link')} areas={areas} projects={projects} sources={sources} openId={params.get('id')} onAdd={() => add({ kind: 'link' })} onEdit={setModal} onLink={linkSheet} onUnlink={unlinkSheet} onChanged={load} />
      ) : project ? (
        <>
          <ProjectHeader project={project} items={items.filter(i => i.project_id === project.id)} areas={areas} members={members} onStep={step => stepProject(project, step)}
            onEdit={() => setProjectModal(project)} onEditItem={setModal} onAdd={kind => add({ area_id: project.area_id, project_id: project.id, kind })} />
          {taskViews}
        </>
      ) : areaId === 'projects' ? (
        projectCards(projects, { full: true, onTemplates: setTemplatesFor })
      ) : area ? (
        <AreaDetail
          key={area.id} area={area} members={members} items={items.filter(i => i.area_id === area.id)} numbers={numbers.filter(n => n.area_id === area.id)}
          money={money(area)} projects={projectCards(projects.filter(p => p.area_id === area.id && p.status !== 'done'), { areaId: area.id })} tasks={nextTasks(area)} blocked={blockedTasks(area)}
          outcomes={<OutcomesPanel area={area} spaceId={space.id} outcomes={outcomes.filter(o => o.area_id === area.id)} weeks={outcomeWeeks} sources={sources} onChanged={load} />}
          sources={sources.filter(s => s.area_id === area.id).map(s => <SourcePanel key={s.id} source={s} docId={docOf(s)} compact onChanged={load} />)}
          onSaveStatus={saveStatus} onSaveNumbers={saveNumbers} onAdd={kind => add({ area_id: area.id, kind })} onEdit={setModal}
        />
      ) : (
        <Overview data={data} members={members} pulled={pulled} userId={user.id} onToggle={toggle} onEdit={setModal} onPull={pull} money={money} />
      )}

      {modal && (
        <ItemModal
          key={modal.id || 'new'} item={modal} areas={areas} members={members} items={items} blockers={blockers}
          sections={sections} projects={projects} labels={[...new Set(items.flatMap(i => i.labels || []))].sort()} onNewSection={addSection}
          onSave={saveItem} onDelete={deleteItem} onClose={() => setModal(null)}
          onCommented={(item, c) => notify(members.map(m => m.user_id), 'business_comment', `${nameOf(user.id)} commented on ${item.title}`, c.body.slice(0, 140), `business_comment:${c.id}`)}
        />
      )}
      {projectModal && <ProjectModal key={projectModal.id || 'new'} project={projectModal} areas={areas} members={members} onSave={saveProject} onDelete={deleteProject} onClose={() => setProjectModal(null)} />}
      {templatesFor && <TemplatesModal templates={templates} areaName={templatesFor.name} onUse={applyTemplate} onSave={saveTemplate} onDelete={deleteTemplate} onClose={() => setTemplatesFor(null)} />}
      {settings && <SpaceSettings space={space} areas={areas} onChanged={() => reloadSpaces(user.id)} onNewSpace={onNewSpace} onImport={() => { setSettings(false); setImporting(true) }} onClose={() => setSettings(false)} />}
      {importing && <ImportModal space={space} userId={user.id} areas={areas} items={items} sections={sections} onDone={load} onClose={() => setImporting(false)} />}
      {notice && <div className="business-notice" role="status"><span>{notice.text}</span>{notice.undo && <button onClick={() => { setNotice(null); notice.undo() }}>Undo</button>}</div>}
    </div>
  )
}
