import { useState, useEffect, useCallback, useRef } from 'react'
import { Navigate, Link, NavLink, useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { format, startOfWeek, addDays, parseISO } from 'date-fns'
import { X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { useBusinessSpaces, reloadSpaces } from '../hooks/useBusinessSpaces'
import { familyName, paths, roomVars, sourceValue } from '../lib/business'
import { defaultLayout, widgetsFor } from '../lib/businessWidgets'
import { uneven } from '../lib/businessLoad'
import { nameFor } from '../lib/customWidgets'
import { useWidgetLayout } from '../hooks/useWidgetLayout'
import { syncSource } from '../lib/businessSync'
import { pullBusinessItem, loadPulledIds } from '../lib/businessPull'
import Doors from '../components/business/Doors'
import ShareLoad from '../components/business/ShareLoad'
import Requests from '../components/shared/Requests'
import RoomHeader from '../components/business/RoomHeader'
import AreaSettings from '../components/business/AreaSettings'
import WidgetGrid from '../components/business/WidgetGrid'
import Widgets from '../components/business/Widgets'
import TodayView from '../components/business/TodayView'
import ReviewView from '../components/business/ReviewView'
import ImportModal from '../components/business/ImportModal'
import TaskViews from '../components/business/TaskViews'
import ItemModal from '../components/business/ItemModal'
import ProjectModal from '../components/business/ProjectModal'
import ProjectCards from '../components/business/ProjectCards'
import ProjectHeader from '../components/business/ProjectHeader'
import NotesView from '../components/business/NotesView'
import Enquiries from '../components/business/Enquiries'
import DocsView from '../components/business/DocsView'
import TemplatesModal from '../components/business/TemplatesModal'
import SpaceSettings from '../components/business/SpaceSettings'
import StartSpace from '../components/business/StartSpace'

const LAST_SPACE = 'business-space'
const lastSpace = () => { try { return localStorage.getItem(LAST_SPACE) } catch { return null } }

// Decides between setting up and showing; everything else is in BusinessView.
export default function BusinessPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { spaces, loading, error } = useBusinessSpaces()
  const [chosen, setChosen] = useState(lastSpace)
  const [starting, setStarting] = useState(false)

  function choose(id) {
    setChosen(id)
    try { localStorage.setItem(LAST_SPACE, id) } catch { /* private browsing */ }
  }

  if (loading) return <p style={{ textAlign: 'center', padding: 40 }}>Loading…</p>
  if (error) return <p role="alert" className="card">Couldn't load your business spaces. Refresh to try again.</p>
  const space = spaces.find(s => s.id === chosen) || spaces[0]
  if (!space || starting) {
    return (
      <div>
        <header className="business-company"><h1>Business</h1></header>
        <StartSpace
          defaultName={user.user_metadata?.full_name?.split(' ')[0] || ''}
          onCreated={async id => { await reloadSpaces(user.id); choose(id); setStarting(false); navigate('/business') }}
          onCancel={space ? () => setStarting(false) : null}
        />
      </div>
    )
  }
  return <BusinessView chosen={space} spaces={spaces} onSwitch={choose} onNewSpace={() => setStarting(true)} />
}

const planDates = () => ({
  today: format(new Date(), 'yyyy-MM-dd'),
  week: format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd'),
})

const LOG_DAYS = 60
const SYNC_AFTER = 60 * 60 * 1000 // re-read a linked sheet once an hour while someone's looking
const EMPTY = { areas: [], sections: [], projects: [], items: [], blockers: [], numbers: [], months: [], templates: [], goals: [], checklists: [], entries: [], logs: [], sources: [], outcomes: [], outcomeWeeks: [], meetings: [], dumps: [] }

// /business is the front page, across every company you're in. /business/today and
// the like cover one company at a time. /business/:areaId is one business.
const PAGES = { today: 'Today', notes: 'Ideas & meetings', review: 'Weekly review', settings: 'Settings' }
const ROOM = { tasks: 'Tasks', enquiries: 'Enquiries', projects: 'Projects', notes: 'Ideas & meetings', docs: 'Docs', numbers: 'Numbers', settings: 'Settings' }

// Links from before each business had its own pages still land in the right place.
function movedTo(page, params, data) {
  const id = params.get('id'), view = params.get('view')
  const at = { projects: data.projects.find(p => p.id === id), docs: data.items.find(i => i.id === id), notes: data.meetings.find(m => m.id === id) }[page]?.area_id
  if (at) return `${paths.area(at, page)}?id=${id}`
  if (page === 'tasks' && params.get('area')) return paths.area(params.get('area'), 'tasks') + (view ? `?view=${view}` : '')
  return page === 'projects' || page === 'docs' ? '/business' : null
}

// What belongs to one company. Someone in two never sees them mixed, except on the front page.
const only = (all, space) => Object.fromEntries(Object.entries(all).map(([k, list]) => [k, list.filter(x => (k === 'goals' ? space.members.some(m => m.user_id === x.user_id) : x.space_id === space.id))]))

function BusinessView({ chosen, spaces, onSwitch, onNewSpace }) {
  const { user } = useAuth()
  const { areaId, tab } = useParams()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [all, setData] = useState(EMPTY)
  const [pulled, setPulled] = useState({ today: [], week: [] })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [modal, setModal] = useState(null)
  const [projectModal, setProjectModal] = useState(null)
  const [templatesFor, setTemplatesFor] = useState(null)
  const inRoom = !!areaId && !PAGES[areaId] && areaId !== 'tasks'
  const layout = useWidgetLayout(user.id, `business:${inRoom ? areaId : 'home'}`)
  const [importing, setImporting] = useState(false)
  const [notice, setNotice] = useState(null) // { text, undo }
  const [retry, setRetry] = useState(null)
  const synced = useRef([])
  const patchData = (key, fn) => setData(prev => ({ ...prev, [key]: fn(prev[key]) }))

  const load = useCallback(async () => {
    const dates = planDates()
    const from = (table, order) => supabase.from(table).select('*').in('space_id', spaces.map(s => s.id)).order(order)
    const [areas, items, blockers, numbers, months, templates, sections, projects, checklists, entries, logs, sources, outcomes, outcomeWeeks, meetings, dumps, goals, today, week] = await Promise.all([
      from('business_areas', 'sort_order'), from('business_items', 'created_at'), from('business_blockers', 'item_id'),
      from('business_numbers', 'sort_order'), from('business_months', 'month'), from('business_templates', 'name'), from('business_sections', 'sort_order'), from('business_projects', 'created_at'),
      from('business_checklists', 'created_at'), from('business_checklist_items', 'sort_order'), from('business_checklist_log', 'for_date').gte('for_date', format(addDays(new Date(), -LOG_DAYS), 'yyyy-MM-dd')),
      from('business_sources', 'created_at'), from('business_outcomes', 'sort_order'), from('business_outcome_weeks', 'week_start'),
      from('business_meetings', 'held_on'), from('business_dumps', 'created_at').is('sorted_at', null),
      supabase.from('goals').select('id, user_id, primary_goal, level, quarter, year, tracking_type, metric_start, metric_current, metric_target, metric_unit').eq('category', 'Business').in('user_id', [...new Set(spaces.flatMap(s => s.members.map(m => m.user_id)))]),
      loadPulledIds({ to: 'today', date: dates.today, userId: user.id }),
      loadPulledIds({ to: 'week', date: dates.week, userId: user.id }),
    ])
    const failed = [areas, items, blockers, numbers, months, templates, sections, projects, checklists, entries, logs, sources, outcomes, outcomeWeeks, meetings, dumps].find(r => r.error)
    setError(failed ? `Couldn't load everything: ${failed.error.message}` : '')
    if (!failed) {
      setData({
        checklists: checklists.data, entries: entries.data, logs: logs.data, sources: sources.data, outcomes: outcomes.data, outcomeWeeks: outcomeWeeks.data, meetings: meetings.data, dumps: dumps.data,
        areas: spaces.flatMap(s => areas.data.filter(a => a.space_id === s.id)), sections: sections.data, projects: projects.data, items: items.data, blockers: blockers.data, numbers: numbers.data.map(n => (n.source_id ? { ...n, value: String(sourceValue(sources.data.find(x => x.id === n.source_id), n.source_metric) ?? n.value) } : n)), months: months.data, templates: templates.data, goals: goals.data || [] })
      setPulled({ today, week })
    }
    setLoading(false)
  }, [spaces, user.id])

  // Load, then refresh when the tab is reopened so other people's changes show up.
  useEffect(() => {
    load() // eslint-disable-line react-hooks/set-state-in-effect
    const onVisible = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('tasks:refresh', load)
    return () => { document.removeEventListener('visibilitychange', onVisible); window.removeEventListener('tasks:refresh', load) }
  }, [load])

  // Keep linked sheets fresh without anyone pressing a button. A failure shows
  // on the sheet itself, next to the last figures that did load.
  const sources = all.sources
  useEffect(() => {
    const old = sources.filter(s => !synced.current.includes(s.id) && Date.now() - new Date(s.last_synced_at || 0) > SYNC_AFTER)
    if (!old.length) return
    synced.current.push(...old.map(s => s.id))
    Promise.all(old.map(s => syncSource(s.id))).then(out => { if (out.some(o => o.source)) load() })
  }, [sources, load])

  // On phones the tabs scroll sideways, so bring the open one into view.
  useEffect(() => {
    if (!loading) document.querySelector('.business-tabs .active')?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [areaId, tab, loading])

  // A link to one task opens it, then tidies the address so Back works as expected.
  const taskId = params.get('task')
  useEffect(() => {
    if (loading || !taskId) return
    const task = all.items.find(i => i.id === taskId)
    if (task) setModal(task) // eslint-disable-line react-hooks/set-state-in-effect
    setParams(p => { p.delete('task'); return p }, { replace: true })
  }, [taskId, loading, all.items, setParams])

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 8000)
    return () => clearTimeout(t)
  }, [notice])

  if (loading) return <p style={{ textAlign: 'center', padding: 40 }}>Loading…</p>
  const area = all.areas.find(a => a.id === areaId)
  const space = spaces.find(s => s.id === area?.space_id) || chosen
  const data = areaId ? only(all, space) : all
  const { areas, sections, projects, items, blockers, numbers, templates } = data
  const members = [...new Map((areaId ? [space] : spaces).flatMap(s => s.members).map(m => [m.user_id, m])).values()]
  const spaceOf = x => spaces.find(s => s.id === x?.space_id) || space
  const moved = !area && movedTo(areaId, params, all)
  if (moved) return <Navigate to={moved} replace />
  if (areaId && !area && !PAGES[areaId] && areaId !== 'tasks') return <Navigate to="/business" replace />
  // Enquiries can only be read by the person who logs them, so shared businesses don't get the page.
  const alone = space.members.length === 1
  const rooms = Object.entries(ROOM).filter(([id]) => id !== 'enquiries' || alone)
  if (tab && (!area || !rooms.some(([id]) => id === tab))) return <Navigate to={area ? paths.area(area.id) : '/business'} replace />
  const page = area ? tab || 'home' : areaId || 'home'
  const project = area && tab === 'projects' ? projects.find(p => p.id === params.get('id')) : null

  const nameOf = id => members.find(m => m.user_id === id)?.display_name
  const fail = (message, again) => { setError(message); setRetry(() => again || null) }

  async function notify(about, userIds, type, title, body, sourceId, link) {
    const others = [...new Set(userIds)].filter(id => id && id !== user.id)
    if (!others.length) return
    const { data: { session } } = await supabase.auth.getSession()
    others.forEach(to => fetch('/api/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` },
      body: JSON.stringify({ to_user_id: to, type, title, body, link, source_id: sourceId, space_id: spaceOf(about).id }),
    }).catch(() => {})) // it's saved either way
  }

  // A plain history of what happened on a task, like Asana's activity log. Never
  // blocks the action it's logging — if it fails to save, the task change still stands.
  const LOGGED_FIELDS = ['title', 'owner_id', 'due_date', 'priority_level']
  function logActivity(item, kind, detail = {}) {
    supabase.from('business_activity').insert({ space_id: item.space_id, item_id: item.id, user_id: user.id, kind, detail }).then(() => {})
  }

  async function saveItem(values, blockedBy) {
    const before = modal
    const isNew = !before.id
    const query = before.id
      ? supabase.from('business_items').update(values).eq('id', before.id)
      : supabase.from('business_items').insert({ ...values, space_id: spaceOf(before).id, meeting_id: before.meeting_id || null, created_by: user.id })
    const { data: saved, error: err } = await query.select().single()
    if (err) return `Couldn't save: ${err.message}`
    if (isNew) {
      logActivity(saved, 'created')
    } else {
      const changes = LOGGED_FIELDS.filter(f => (before[f] || null) !== (values[f] || null)).map(f => ({ field: f, from: before[f] || null, to: values[f] || null }))
      if (changes.length) logActivity(saved, 'edited', { changes })
      if (!before.done && saved.done) logActivity(saved, 'completed')
      else if (before.done && !saved.done) logActivity(saved, 'reopened')
    }
    if (before.dump_id) await supabase.from('business_dumps').update({ sorted_at: new Date().toISOString() }).eq('id', before.dump_id)
    const old = blockers.filter(b => b.item_id === saved.id).map(b => b.blocked_by)
    const add = blockedBy.filter(id => !old.includes(id)), drop = old.filter(id => !blockedBy.includes(id))
    const results = await Promise.all([
      add.length && supabase.from('business_blockers').insert(add.map(id => ({ space_id: saved.space_id, item_id: saved.id, blocked_by: id }))),
      drop.length && supabase.from('business_blockers').delete().eq('item_id', saved.id).in('blocked_by', drop),
    ])
    if (saved.owner_id && saved.owner_id !== before.owner_id) {
      notify(saved, [saved.owner_id], 'business_task', `${nameOf(user.id)} asked you to do a task`, saved.title, `business_task:${saved.id}:${saved.owner_id}:${Date.now()}`, '/?find=requests')
    }
    setModal(null)
    await load()
    const failed = results.find(r => r && r.error)
    if (failed) setError(`Saved, but couldn't link the tasks: ${failed.error.message}`)
    return null
  }

  async function deleteItem() {
    if (!confirm('Delete this for everyone who can see it?')) return
    const { error: err } = await supabase.from('business_items').delete().eq('id', modal.id)
    if (err) { setError(`Couldn't delete: ${err.message}`); return }
    setModal(null)
    load()
  }

  // Change the same thing on one or several tasks.
  async function patchTasks(ids, patch) {
    const before = all.items.filter(i => ids.includes(i.id))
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
      if (given.length) notify(given[0], [patch.owner_id], 'business_task', `${nameOf(user.id)} asked you to do ${given.length === 1 ? 'a task' : `${given.length} tasks`}`, given.map(i => i.title).join(', ').slice(0, 140), `business_task:${given[0].id}:${patch.owner_id}:${Date.now()}`, '/?find=requests')
    }
    // Taking something off someone's plate needs no answer, but they should know.
    const taken = patch.owner_id === user.id ? before.filter(i => i.owner_id && i.owner_id !== user.id) : []
    ;[...new Set(taken.map(i => i.owner_id))].forEach(from => {
      const theirs = taken.filter(i => i.owner_id === from)
      notify(theirs[0], [from], 'business_task', `${nameOf(user.id)} took ${theirs.length === 1 ? 'a task' : `${theirs.length} tasks`} off you`, theirs.map(i => i.title).join(', ').slice(0, 140), `business_task:taken:${theirs[0].id}:${Date.now()}`, paths.task(theirs[0]))
    })
    if ('owner_id' in patch) {
      const to = !patch.owner_id ? null : patch.owner_id === user.id ? 'you' : nameOf(patch.owner_id), what = before.length === 1 ? `“${before[0].title}”` : `${before.length} tasks`
      setNotice({ text: !to ? `${what} has no owner now` : to === 'you' ? `${what} ${before.length === 1 ? 'is' : 'are'} yours` : `Asked ${to} to do ${what}`, undo: before.length === 1 && !taken.length ? () => patchTasks(ids, { owner_id: before[0].owner_id }) : null })
    }
    if (patch.stage || 'owner_id' in patch) await load()
    return true
  }

  async function addSection(inArea, given, project_id = null) {
    const space_id = all.areas.find(a => a.id === inArea).space_id
    const name = given || window.prompt('Name for the new section')?.trim()
    if (!name) return null
    const order = Math.max(-1, ...all.sections.filter(s => s.area_id === inArea).map(s => s.sort_order)) + 1
    const { data: made, error: err } = await supabase.from('business_sections').insert({ space_id, area_id: inArea, name, sort_order: order, ...(project_id ? { project_id } : {}) }).select().single()
    if (err) { setError(`Couldn't add the section: ${err.message}`); return null }
    patchData('sections', list => [...list, made])
    return made.id
  }
  async function renameSection(s, name) {
    const { error: err } = await supabase.from('business_sections').update({ name }).eq('id', s.id)
    if (err) { setError(`Couldn't rename it: ${err.message}`); return }
    patchData('sections', list => list.map(x => x.id === s.id ? { ...x, name } : x))
  }
  // Puts these sections in this order. Any others in the business keep their places.
  async function arrangeSections(areaId, ids) {
    const next = [...ids], list = all.sections.filter(x => x.area_id === areaId).map(x => (ids.includes(x.id) ? next.shift() : x.id))
    const before = all.sections, place = x => (x.area_id === areaId ? { ...x, sort_order: list.indexOf(x.id) } : x)
    patchData('sections', l => l.map(place).sort((a, b) => a.sort_order - b.sort_order))
    const results = await Promise.all(before.filter(x => x.area_id === areaId && x.sort_order !== list.indexOf(x.id)).map(x => supabase.from('business_sections').update({ sort_order: list.indexOf(x.id) }).eq('id', x.id)))
    const failed = results.find(r => r.error)
    if (failed) { setError(`Couldn't move it: ${failed.error.message}`); await load() }
  }
  function moveSection(s, dir) {
    const ids = sections.filter(x => x.area_id === s.area_id && !x.project_id).map(x => x.id), at = ids.indexOf(s.id)
    ids.splice(at + dir, 0, ids.splice(at, 1)[0])
    return arrangeSections(s.area_id, ids)
  }
  async function removeSection(s, sure) {
    if (!sure && !confirm(`Delete the ${s.name} section? Its tasks stay, without a section.`)) return
    const { error: err } = await supabase.from('business_sections').delete().eq('id', s.id)
    if (err) { setError(`Couldn't delete it: ${err.message}`); return false }
    await load()
    return true
  }

  async function move(item, stage) {
    patchData('items', list => list.map(i => i.id === item.id ? { ...i, stage, done: stage === 'done' } : i))
    const { data: saved, error: err } = await supabase.from('business_items').update({ stage }).eq('id', item.id).select().single()
    if (err) { await load(); fail(`That didn't save, so it's been put back: ${err.message}`, () => move(item, stage)); return }
    fail('')
    if (saved.done !== item.done) logActivity(saved, saved.done ? 'completed' : 'reopened')
    if (saved.done && !item.repeats) setNotice({ text: `Done: ${item.title}`, undo: () => move(saved, item.stage === 'done' ? 'todo' : item.stage) })
    load() // checklists, repeats and day plans may have moved with it
  }
  const toggle = item => move(item, item.done ? 'todo' : 'done')

  async function duplicate(item) {
    const { data: saved, error: err } = await supabase.from('business_items').insert({
      space_id: item.space_id, area_id: item.area_id, kind: item.kind, title: `${item.title} (copy)`,
      detail: item.detail, url: item.url, owner_id: item.owner_id, collaborator_ids: item.collaborator_ids || [],
      section_id: item.section_id, project_id: item.project_id, labels: item.labels || [],
      start_date: item.start_date, due_date: item.due_date, effort: item.effort, is_milestone: item.is_milestone,
      priority_level: item.priority_level, repeats: item.repeats, meeting_id: item.meeting_id,
      subtasks: (item.subtasks || []).map(s => ({ ...s, complete: false })),
      created_by: user.id,
    }).select().single()
    if (err) { setError(`Couldn't duplicate it: ${err.message}`); return }
    logActivity(saved, 'duplicated', { from: item.title })
    patchData('items', list => [...list, saved])
    setNotice({ text: `Duplicated: ${item.title}`, undo: () => { patchData('items', list => list.filter(i => i.id !== saved.id)); supabase.from('business_items').delete().eq('id', saved.id) } })
  }

  // Opens it prefilled, same as any new task — nothing's created until it's saved.
  const followUp = item => add({
    area_id: item.area_id, project_id: item.project_id, section_id: item.section_id,
    title: `Follow up: ${item.title}`, owner_id: item.owner_id, priority_level: item.priority_level,
    due_date: format(addDays(new Date(), 1), 'yyyy-MM-dd'),
  })

  async function pull(item, to) {
    const { error: err } = await pullBusinessItem(item, { to, date: planDates()[to], userId: user.id, spaceName: spaceOf(item).name })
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

  // Name, picture, colour and the rest: not a status update, so it leaves "Updated by" alone.
  async function saveArea(id, values) {
    const { data: saved, error: err } = await supabase.from('business_areas').update(values).eq('id', id).select().single()
    if (err) { fail(`Couldn't save: ${err.message}`, () => saveArea(id, values)); return }
    fail('')
    patchData('areas', list => list.map(a => a.id === id ? saved : a))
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
    const { space_id } = all.areas.find(a => a.id === id)
    const { data: saved, error: err } = await supabase.from('business_months')
      .upsert({ space_id, area_id: id, ...values, updated_at: new Date().toISOString() }, { onConflict: 'area_id,month' }).select().single()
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
    navigate(paths.project(made))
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
    if (!before.id) navigate(paths.project(made))
    return null
  }
  async function lookProject(p, look) { // { color } or { icon }
    const put = x => patchData('projects', list => list.map(y => (y.id === p.id ? { ...y, ...x } : y))), was = Object.fromEntries(Object.keys(look).map(k => [k, p[k] ?? null]))
    put(look)
    const { error: err } = await supabase.from('business_projects').update(look).eq('id', p.id)
    if (err) { put(was); fail(`That didn't save: ${err.message}`, () => lookProject(p, look)) }
  }
  async function deleteProject() {
    if (!confirm('Delete this project for everyone? Its tasks and links stay.')) return
    const { error: err } = await supabase.from('business_projects').delete().eq('id', projectModal.id)
    if (err) { setError(`Couldn't delete it: ${err.message}`); return }
    setProjectModal(null)
    navigate(paths.area(projectModal.area_id, 'projects'))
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

  const add = (values = {}) => setModal({ space_id: space.id, kind: 'task', ...values, area_id: values.area_id || area?.id || areas[0]?.id })
  const newProject = () => setProjectModal({ area_id: area.id })
  const on = { saveRoles: (a, roles) => saveArea(a.id, { roles }), give: (task, owner_id) => patchTasks([task.id], { owner_id }), toggle, edit: setModal, pull, add, reload: load, fail, saveMonth, deleteMonth, saveArea }
  const widget = (id, custom) => <Widgets id={id} custom={custom} area={area} space={space} spaces={spaces} data={data} userId={user.id} pulled={pulled} on={on} />
  const makerCtx = { members: area ? space.members : [...new Map(spaces.flatMap(s => s.members).map(m => [m.user_id, m])).values()], areas, items: area ? items.filter(i => i.area_id === area.id) : items, userId: user.id }
  const maker = { ctx: makerCtx, one: !!area, style: roomVars(area), nameOf: custom => nameFor(custom, makerCtx) }
  const saveLayout = async order => { const err = await layout.save(order); if (err) fail(`Your layout didn't save: ${err.message}`, () => saveLayout(order)) }
  const widgets = <WidgetGrid key={`widgets-${area?.id}`} order={layout.order} fallback={defaultLayout(area, data, space.members.length > 1)} available={widgetsFor(area, alone)} render={widget} onSave={saveLayout} maker={maker} />
  // Told on the front page and in any business you share, never in a private one.
  const lopsided = page === 'home' && (area ? [space] : spaces).find(s => uneven(s, all.items, user.id))
  const share = lopsided && <ShareLoad key={`load-${lopsided.id}`} space={lopsided} areas={all.areas} items={all.items} userId={user.id} busy={!!modal || !!taskId} onMove={(ids, owner_id) => patchTasks(ids, { owner_id })} />
  const taskViews = (
    <TaskViews
      key={`${area?.id || space.id}${project?.id}${params.get('view')}`} userId={user.id} quick={project ? '' : params.get('view')} project={project} projects={area && !project ? projects.filter(p => p.area_id === area.id) : projects}
      items={items} blockers={blockers} sections={sections} areas={areas} members={members} pulled={pulled} areaId={project ? null : area?.id}
      onAdd={add} onEdit={setModal} onToggle={toggle} onPull={pull} onPatch={patchTasks} onTemplates={() => setTemplatesFor(area)} onNewProject={newProject} onLook={lookProject} onSections={{ add: addSection, rename: renameSection, arrange: arrangeSections, remove: removeSection }}
      onDuplicate={duplicate} onFollowUp={followUp}
    />
  )
  const notes = <NotesView key={`notes-${area?.id || space.id}`} space={space} area={area} userId={user.id} data={data} openId={params.get('id')} onAdd={add} onEdit={setModal} onToggle={toggle} onChanged={load} onError={fail} />
  const tabClass = ({ isActive }) => `tab-item ${isActive ? 'active' : ''}`
  const openCount = area && items.filter(i => i.area_id === area.id && i.kind === 'task' && !i.done).length

  return (
    <div className="business" style={{ '--section-tab-color': 'var(--business)', ...roomVars(area) }}>
      {area ? (
        <RoomHeader key={`top-${area.id}`} space={space} area={area} areas={all.areas} full={page === 'home'} numbers={numbers.filter(n => n.area_id === area.id)} onSaveStatus={saveStatus} onSaveNumbers={saveNumbers}
          onAdd={() => add(project ? { project_id: project.id } : { kind: page === 'docs' ? 'link' : 'task' })} />
      ) : (
        <header className="business-company"><h1>Business</h1><p>{format(new Date(), 'EEEE d MMMM')}</p></header>
      )}

      {error && (
        <div role="alert" className="card card-sm mb-4 flex items-center gap-3" style={{ color: 'var(--danger)', fontSize: 14 }}>
          <span style={{ flex: 1 }}>{error}</span>
          {retry && <button className="btn btn-sm btn-ghost" onClick={() => { fail(''); retry() }}>Try again</button>}
          <button className="btn-icon" aria-label="Dismiss" onClick={() => fail('')}><X size={13} /></button>
        </div>
      )}

      <nav className="tab-bar business-tabs" aria-label={area ? area.name : 'Business'}>
        <NavLink to={area ? paths.area(area.id) : '/business'} end className={tabClass}>Home</NavLink>
        {(area ? rooms : Object.entries(PAGES)).map(([id, name]) => <NavLink key={id} to={area ? paths.area(area.id, id) : `/business/${id}`} className={tabClass}>{name}{id === 'tasks' && openCount > 0 && <small> {openCount}</small>}</NavLink>)}
      </nav>

      {!area && page !== 'home' && spaces.length > 1 && (
        <div className="flex gap-1 wrap mb-4" role="group" aria-label="Which businesses">{spaces.map(s => <button key={s.id} className="business-chip" aria-pressed={s.id === space.id} onClick={() => onSwitch(s.id)}>{familyName(s, user.id)}</button>)}</div>
      )}

      {!area ? (
        page === 'tasks' ? taskViews
          : page === 'today' ? <TodayView key={space.id} space={space} userId={user.id} data={data} todayIds={pulled.today} onToggle={toggle} onEdit={setModal} onPull={pull} onUnpull={unpull} onChanged={load} onError={fail} />
          : page === 'review' ? <ReviewView key={space.id} space={space} userId={user.id} data={data} onPatch={patchTasks} onEdit={setModal} onChanged={load} onError={fail} />
          : page === 'notes' ? notes
          : page === 'settings' ? <SpaceSettings key={space.id} space={space} areas={areas} onChanged={() => reloadSpaces(user.id)} onNewSpace={onNewSpace} onImport={() => setImporting(true)} />
          : <>
            <Requests businessOnly onChanged={load} />
            <Doors groups={spaces.map(s => ({ space: s, name: familyName(s, user.id), areas: areas.filter(a => a.space_id === s.id) }))} items={items} userId={user.id} onSpace={onSwitch} onError={fail} />
            {share}
            {widgets}
            <p style={{ fontSize: 14, marginTop: 20 }}><Link to="/business/tasks" className="business-more">See every task in one list</Link></p>
          </>
      ) : page === 'home' ? <>{share}{widgets}</>
        : page === 'tasks' ? taskViews
        : project ? <>
          <ProjectHeader project={project} items={items.filter(i => i.project_id === project.id)} areas={areas} members={members} onStep={step => stepProject(project, step)}
            onLook={lookProject} onEdit={() => setProjectModal(project)} onEditItem={setModal} onAdd={kind => add({ area_id: project.area_id, project_id: project.id, kind })} />
          {taskViews}
        </>
        : page === 'projects' ? <ProjectCards projects={projects.filter(p => p.area_id === area.id)} items={items} area={area} members={members} onNew={newProject} onTemplates={setTemplatesFor} />
        : page === 'notes' ? notes
        : page === 'enquiries' ? <Enquiries key={`enquiries-${area.id}`} area={area} userId={user.id} />
        : page === 'docs' ? <DocsView base={paths.area(area.id, 'docs')} links={items.filter(i => i.kind === 'link' && i.area_id === area.id)} areas={areas} projects={projects} sources={data.sources} openId={params.get('id')} onAdd={() => add({ kind: 'link' })} onEdit={setModal} onLink={linkSheet} onUnlink={unlinkSheet} onChanged={load} />
        : page === 'numbers' ? <div style={{ display: 'grid', gap: 16 }}>{widget('money')}{widget('results')}{data.sources.some(s => s.area_id === area.id) && widget('sheet')}</div>
        : <AreaSettings key={`settings-${area.id}`} space={space} area={area} areas={areas} data={data} sections={sections.filter(s => s.area_id === area.id && !s.project_id)} onSaveArea={saveArea} onSections={{ add: addSection, rename: renameSection, move: moveSection, remove: removeSection }} onReload={load} onError={fail} onSpace={onSwitch} />}

      {modal && (
        <ItemModal
          key={modal.id || 'new'} item={modal} userId={user.id} {...only({ areas: all.areas, items: all.items, blockers: all.blockers, sections: all.sections, projects: all.projects }, spaceOf(modal))} members={spaceOf(modal).members}
          labels={[...new Set(all.items.filter(i => i.space_id === spaceOf(modal).id).flatMap(i => i.labels || []))].sort()} onNewSection={addSection}
          onSave={saveItem} onDelete={deleteItem} onClose={() => setModal(null)}
          onCommented={(item, c, at) => {
            const tell = (ids, did) => notify(item, ids, 'business_comment', `${nameOf(user.id)} ${did} ${item.title}`, c.body.slice(0, 140), `business_comment:${c.id}`, paths.task(item))
            tell(at, 'mentioned you on')
            tell(spaceOf(item).members.map(m => m.user_id).filter(id => !at.includes(id)), 'commented on')
          }}
        />
      )}
      {projectModal && <ProjectModal key={projectModal.id || 'new'} project={projectModal} areas={areas} members={members} onSave={saveProject} onDelete={deleteProject} onClose={() => setProjectModal(null)} />}
      {templatesFor && <TemplatesModal templates={templates} areaName={templatesFor.name} onUse={applyTemplate} onSave={saveTemplate} onDelete={deleteTemplate} onClose={() => setTemplatesFor(null)} />}
      {importing && <ImportModal space={space} userId={user.id} areas={areas} items={items} sections={sections} onDone={load} onClose={() => setImporting(false)} />}
      {notice && <div className="business-notice" role="status"><span>{notice.text}</span>{notice.undo && <button onClick={() => { setNotice(null); notice.undo() }}>Undo</button>}</div>}
    </div>
  )
}
