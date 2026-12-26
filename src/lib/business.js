import { format, addDays, addWeeks, endOfWeek, startOfWeek, parseISO, differenceInCalendarDays, getISODay, getDate, endOfMonth } from 'date-fns'
import { PRIORITY_LEVELS, PRIORITY_LABELS, PRIORITY_COLORS, priorityRank } from './constants'

export const COLORS = {
  green:  { label: 'Green',  color: 'var(--finance)', swatch: 'var(--finance)',  tint: 'var(--finance-tint)' },
  blue:   { label: 'Blue',   color: 'var(--career)', swatch: 'var(--career)',   tint: 'var(--career-tint)' },
  violet: { label: 'Violet', color: 'var(--business)', swatch: '#7c3aed', tint: 'var(--business-tint)' },
  gold:   { label: 'Gold',   color: 'var(--creative)', swatch: 'var(--creative)', tint: 'var(--creative-tint)' },
  rose:   { label: 'Rose',   color: 'var(--personal)', swatch: 'var(--personal)', tint: 'var(--personal-tint)' },
}
// The newer looks turn the first blue into brown, so call it what it is.
export const colourName = id => (id === 'blue' && document.documentElement.dataset.look ? 'Brown' : COLORS[id].label)
export const areaStyle = area => COLORS[area?.color] || COLORS.violet

export const PROJECT_COLOURS = [['#b5521a', 'Papaya'], ['#a3342b', 'Brick'], ['#ad2f5c', 'Berry'], ['#d9738f', 'Pink'], ['#74406f', 'Plum'], ['#2f4c9c', 'Cobalt'], ['#0f6c86', 'Teal'], ['#1f6b4c', 'Green'], ['#66681c', 'Olive'], ['#c28a1c', 'Mustard'], ['#5a3a28', 'Brown'],
  ['#f1937e', 'Coral'], ['#f3bfb3', 'Peach'], ['#f0bd62', 'Amber'], ['#b9d077', 'Lime'], ['#93b6ec', 'Sky'], ['#d3a9ea', 'Lilac']]
// A project's own colour, or its business's.
export const projectColour = (project, area) => project?.color || areaStyle(area).color

// Inside one business, everything that is normally violet takes that business's
// colour. Violet is the default already (and would point at itself).
export const roomVars = area => (area && area.color !== 'violet' ? { '--business': areaStyle(area).color, '--business-tint': areaStyle(area).tint } : {})

// Active ones lead the front page. The others wait their turn.
export const AREA_STATUS = {
  active: { label: 'Active', hint: 'Running now', color: 'var(--success)' },
  background: { label: 'In the background', hint: 'Slowly, when there is time', color: 'var(--text-3)' },
  idea: { label: 'An idea', hint: 'Not started', color: 'var(--border-light)' },
  paused: { label: 'Paused', hint: 'Stopped for now', color: 'var(--text-3)' },
}
export const statusOf = area => area?.status || 'active'

// A company is known by who is in it: "With Fatima", or "Just you".
export const familyName = (space, userId) => {
  const others = space.members.filter(m => m.user_id !== userId).map(m => m.display_name)
  return others.length ? `With ${others.join(' and ')}` : 'Just you'
}

// Phase 83 adds a cover and a status to each business, and a business to each
// thought. Until it has run, everything counts as active and the brain dump is shared.
export const hasPhase83 = areas => areas.some(a => 'cover' in a)

// Where things live, so every link agrees.
export const paths = {
  area: (id, tab) => `/business/${id}${tab ? `/${tab}` : ''}`,
  task: t => `/business/${t.area_id}/tasks?task=${t.id}`,
  project: p => `/business/${p.area_id}/projects?id=${p.id}`,
  doc: l => `/business/${l.area_id}/docs?id=${l.id}`,
  meeting: m => (m.area_id ? `/business/${m.area_id}/notes?id=${m.id}` : `/business/notes?id=${m.id}`),
}

export const HEALTH = {
  on_track: { label: 'On track',     color: 'var(--success)' },
  watch:    { label: 'Keep an eye',  color: 'var(--warning)' },
  stuck:    { label: 'Needs a push', color: 'var(--danger)' },
}

export const STAGES = [['todo', 'To do'], ['doing', 'Doing'], ['waiting', 'Waiting'], ['done', 'Done']]
export const REPEATS = [['', "Doesn't repeat"], ['daily', 'Every day'], ['weekly', 'Every week'], ['fortnightly', 'Every 2 weeks'], ['monthly', 'Every month']]

export const EFFORT = {
  small:  { label: 'Small',  hint: 'up to an hour',  points: 1 },
  medium: { label: 'Medium', hint: 'about half a day', points: 3 },
  large:  { label: 'Large',  hint: 'a day or more',  points: 6 },
}

export const GLOSSARY = [
  ['Company', 'Everything in one place, and the people in it. Nobody outside it can see anything.'],
  ['Business', 'One part of the company, such as Cleaning or Airbnb. Every task belongs to one.'],
  ['Project', 'Work with an end, such as a client job.'],
  ['Section', 'A heading that groups tasks inside a business, such as Phase 1. Just for order.'],
  ['Stage', 'How far one task has got: To do, Doing, Waiting or Done.'],
  ['Steps', "A project's own path, such as Idea, Booked, Editing. Optional."],
  ['Checklist', 'A routine you repeat, such as Monday admin. Only needs a tick.'],
]

export const CREATIVE_STEPS = ['Idea', 'Developing', 'Ready to pitch', 'Booked', 'Pre-production', 'Production', 'Editing', 'Delivered', 'Portfolio']

export const PROJECT_STATUS = {
  active:  { label: 'Active',   badge: 'badge-success' },
  planned: { label: 'Planned',  badge: 'badge-warning' },
  on_hold: { label: 'On hold',  badge: 'badge-danger' },
  done:    { label: 'Finished', badge: 'badge-success' },
}

// Google Docs, Sheets, Slides, Forms and Drive links can be shown inside the app.
// Returns the address to put in the frame, or null for anything else.
export function googleEmbed(link) {
  let u
  try { u = new URL(link) } catch { return null }
  if (u.protocol !== 'https:') return null
  const path = u.pathname
  if (u.hostname === 'docs.google.com') {
    if (/^\/(spreadsheets|document|presentation|forms)\/(u\/\d+\/)?d\/e\//.test(path)) return u.href // already a published page
    const m = path.match(/^\/(spreadsheets|document|presentation|forms)\/((?:u\/\d+\/)?d\/[\w-]+)/)
    if (!m) return null
    if (m[1] === 'forms') return `https://docs.google.com/forms/${m[2]}/viewform?embedded=true`
    const gid = m[1] === 'spreadsheets' && link.match(/[?#&]gid=(\d+)/)
    return `https://docs.google.com/${m[1]}/${m[2]}/edit?rm=minimal${gid ? `#gid=${gid[1]}` : ''}`
  }
  if (u.hostname === 'drive.google.com') {
    const file = path.match(/^\/file\/(?:u\/\d+\/)?d\/([\w-]+)/)
    if (file) return `https://drive.google.com/file/d/${file[1]}/preview`
    const folder = path.match(/^\/drive\/(?:u\/\d+\/)?folders\/([\w-]+)/)
    if (folder) return `https://drive.google.com/embeddedfolderview?id=${folder[1]}#list`
  }
  return null
}

const iso = d => format(d, 'yyyy-MM-dd')

export function dueState(item, now = new Date()) {
  if (!item.due_date) return null
  if (item.due_date < iso(now)) return 'overdue'
  if (item.due_date <= iso(addDays(now, 3))) return 'soon'
  return 'later'
}

// Pressing = marked urgent, overdue, or due in the next 3 days.
export function isPressing(item, now = new Date()) {
  if (item.kind !== 'task' || item.done) return false
  return item.priority_level === 'urgent' || ['overdue', 'soon'].includes(dueState(item, now))
}

export function sortTasks(a, b) {
  const ad = a.due_date || '9999', bd = b.due_date || '9999'
  if (ad !== bd) return ad < bd ? -1 : 1
  const p = priorityRank(a.priority_level) - priorityRank(b.priority_level)
  if (p) return p
  return (a.created_at || '') < (b.created_at || '') ? -1 : 1
}

// Open tasks this one is still waiting for.
export function openBlockers(item, blockers, items) {
  return blockers.filter(b => b.item_id === item.id)
    .map(b => items.find(i => i.id === b.blocked_by))
    .filter(i => i && !i.done)
}

// Would "item is blocked by candidate" make a loop?
export function wouldLoop(itemId, candidateId, blockers) {
  const seen = new Set()
  const queue = [candidateId]
  while (queue.length) {
    const id = queue.pop()
    if (id === itemId) return true
    if (seen.has(id)) continue
    seen.add(id)
    blockers.filter(b => b.item_id === id).forEach(b => queue.push(b.blocked_by))
  }
  return false
}

export const SORTS = {
  due: ['Due date', sortTasks],
  priority: ['Priority', (a, b) => priorityRank(a.priority_level) - priorityRank(b.priority_level) || sortTasks(a, b)],
  name: ['Name', (a, b) => a.title.localeCompare(b.title, 'en', { numeric: true })],
}

// What to do first: pressing before the rest, most important first.
export const byUrgency = (a, b) => (isPressing(b) - isPressing(a)) || SORTS.priority[1](a, b)

const NONE = 'none'
export const GROUP_OPTIONS = [
  ['section', 'Section'], ['project', 'Project'], ['priority', 'Priority'], ['owner', 'Person'], ['stage', 'Stage'],
  ['due', 'Due date'], ['label', 'Label'], ['area', 'Business'], [NONE, 'No groups'],
]

// Every way to group tasks. Each group is { key, name, color?, patch? }, where
// patch is what a task needs to change to belong in that group (used when a
// card is dragged across, or a task is added inside a group).
export function buildGroups(by, tasks, { sections, projects, areas, members, showArea }) {
  const group = (key, name, test, patch, color) => ({ key, name, color, patch, tasks: tasks.filter(test) })
  if (by === 'section') {
    const inUse = areas.filter(a => sections.some(s => s.area_id === a.id) || tasks.some(t => t.area_id === a.id))
    return inUse.flatMap(a => [
      ...sections.filter(s => s.area_id === a.id).map(s => ({
        ...group(s.id, showArea ? `${a.name} · ${s.label || s.name}` : s.label || s.name, t => t.section_id === s.id, { area_id: a.id, section_id: s.id, ...(s.project_id ? { project_id: s.project_id } : {}) }, areaStyle(a).color), section: s,
      })),
      { ...group(`${a.id}-none`, showArea ? `${a.name} · No section` : 'No section', t => t.area_id === a.id && !t.section_id, { area_id: a.id, section_id: null }, areaStyle(a).color), optional: true },
    ])
  }
  if (by === 'project') {
    return [...projects.map(p => ({ ...group(p.id, p.name, t => t.project_id === p.id, { project_id: p.id }, projectColour(p, areas.find(a => a.id === p.area_id))), optional: true })),
      group(NONE, 'No project', t => !t.project_id, { project_id: null })]
  }
  if (by === 'priority') {
    return [...PRIORITY_LEVELS.map(p => group(p, PRIORITY_LABELS[p], t => t.priority_level === p, { priority_level: p }, PRIORITY_COLORS[p])),
      group(NONE, 'No priority', t => !t.priority_level, { priority_level: null })]
  }
  if (by === 'owner') {
    return [...members.map(m => group(m.user_id, m.display_name, t => t.owner_id === m.user_id, { owner_id: m.user_id })),
      group(NONE, 'No owner', t => !t.owner_id, { owner_id: null })]
  }
  if (by === 'stage') return STAGES.map(([id, label]) => group(id, label, t => t.stage === id, { stage: id }))
  if (by === 'due') {
    const now = iso(new Date()), week = iso(endOfWeek(new Date(), { weekStartsOn: 1 })), month = iso(addDays(new Date(), 30))
    return [
      group('overdue', 'Overdue', t => !t.done && t.due_date && t.due_date < now, null, 'var(--danger)'),
      group('week', 'This week', t => t.due_date && (t.due_date >= now || t.done) && t.due_date <= week),
      group('month', 'Next 30 days', t => t.due_date > week && t.due_date <= month),
      group('later', 'Later', t => t.due_date > month && t.due_date > week),
      group(NONE, 'No date', t => !t.due_date, { due_date: null }),
    ]
  }
  if (by === 'label') {
    const labels = [...new Set(tasks.flatMap(t => t.labels || []))].sort((a, b) => a.localeCompare(b))
    return [...labels.map(l => group(l, l, t => t.labels?.includes(l))), group(NONE, 'No label', t => !t.labels?.length)]
  }
  if (by === 'area') return areas.map(a => group(a.id, a.name, t => t.area_id === a.id, { area_id: a.id, section_id: null }, areaStyle(a).color))
  return [group('all', '', () => true, {})]
}

// ── Who's doing what ─────────────────────────────────────────────────────────
export const involves = (task, userId) => task.owner_id === userId || (task.collaborator_ids || []).includes(userId)
export const daysSince = when => differenceInCalendarDays(new Date(), parseISO(when))
export const weekOf = d => iso(startOfWeek(typeof d === 'string' ? parseISO(d) : d, { weekStartsOn: 1 }))
export const isDecision = t => (t.labels || []).some(l => l.toLowerCase() === 'decision')

// Effort is a rough guide. Tasks without one are counted, never guessed.
export function effortOf(tasks) {
  const sized = tasks.filter(t => EFFORT[t.effort])
  return { points: sized.reduce((n, t) => n + EFFORT[t.effort].points, 0), unsized: tasks.length - sized.length }
}

// Has nothing meaningful happened to this task for a while?
export const isQuiet = (t, days) => !t.done && t.kind === 'task' && daysSince(t.last_update_at) >= days
  && !(t.start_date && t.start_date > iso(new Date())) && !(t.follow_up_date && t.follow_up_date > iso(new Date()))

// ── Checklists ───────────────────────────────────────────────────────────────
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export function runsOn(list, date) {
  if (list.paused) return false
  if (list.repeat_on === 'once') return list.on_date === iso(date)
  if (list.repeat_on === 'monthly') return getDate(date) === Math.min(list.month_day, getDate(endOfMonth(date)))
  return list.weekdays.includes(getISODay(date))
}

export function scheduleText(list) {
  if (list.repeat_on === 'once') return format(parseISO(list.on_date), 'EEE d MMM')
  if (list.repeat_on === 'monthly') return `Monthly, day ${list.month_day}`
  const days = [...list.weekdays].sort()
  if (days.length === 7) return 'Every day'
  if (days.join() === '1,2,3,4,5') return 'Weekdays'
  return `Every ${days.map(d => DAYS[d - 1]).join(', ')}`
}

const LOOK_BACK = 14
// What a checklist line needs today. Only the latest miss is ever raised, so
// a week away doesn't come back as a pile of old ticks.
export function entryToday(entry, list, logs, tasks, now = new Date()) {
  const today = iso(now)
  const mine = logs.filter(l => l.entry_id === entry.id)
  const task = entry.item_id ? tasks.find(t => t.id === entry.item_id) : null
  const log = mine.find(l => l.for_date === today)
  const isDue = runsOn(list, now) || mine.some(l => l.moved_to === today)
  if (task?.done && log?.status !== 'done') return null // finished on another day
  let missed = null
  if (!list.paused) {
    const from = entry.created_at.slice(0, 10)
    for (let i = 1; i <= LOOK_BACK; i++) {
      const day = addDays(now, -i), date = iso(day)
      if (date < from) break
      if (!runsOn(list, day) && !mine.some(l => l.moved_to === date)) continue
      const seen = mine.find(l => l.for_date === date)
      if (!seen) missed = date
      break
    }
  }
  if (!isDue && !missed) return null
  return { entry, list, task, log, isDue, missed: isDue ? null : missed }
}

// ── Numbers read from a linked sheet ─────────────────────────────────────────
export const SOURCE_TOTALS = { contacted: 'Contacted', replied: 'Marked as replied', rows: 'Rows in total' }
export function sourceMetrics(source) {
  const s = source?.summary
  if (!s) return []
  const weekly = s.tabs.filter(t => t.kind === 'weekly').flatMap(t => t.columns)
  return [...Object.entries(SOURCE_TOTALS).map(([id, label]) => [`total:${id}`, `${label} (all tabs)`]), ...[...new Set(weekly)].map(c => [`week:${c}`, `${c} (weekly)`])]
}
export function sourceValue(source, metric) {
  const s = source?.summary
  if (!s || !metric) return null
  const [kind, ...rest] = metric.split(':'), key = rest.join(':')
  if (kind === 'total') return s.totals[key] ?? null
  return sourceWeeks(source, metric).at(-1)?.value ?? null
}
export function sourceWeeks(source, metric) {
  const key = (metric || '').replace(/^week:/, '')
  const tab = source?.summary?.tabs.find(t => t.kind === 'weekly' && t.columns.includes(key))
  return (tab?.weeks || []).filter(w => key in w.values).map(w => ({ week: w.week, value: w.values[key] }))
}

export function outcomeWeeks(outcome, weeks, sources) {
  if (outcome.source_id) return sourceWeeks(sources.find(s => s.id === outcome.source_id), outcome.source_metric)
  return weeks.filter(w => w.outcome_id === outcome.id).map(w => ({ week: w.week_start, value: Number(w.value) })).sort((a, b) => (a.week < b.week ? -1 : 1))
}
const FLAT_WEEKS = 3
// Flat = the last three recorded weeks are all the same.
export function isFlat(rows) {
  const last = rows.slice(-FLAT_WEEKS)
  return last.length === FLAT_WEEKS && last.every(r => r.value === last[0].value)
}
export const lastWeeks = (n, now = new Date()) => Array.from({ length: n }, (_, i) => iso(addWeeks(startOfWeek(now, { weekStartsOn: 1 }), i - n + 1)))
