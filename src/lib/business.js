import { format, addDays, endOfWeek } from 'date-fns'
import { PRIORITY_LEVELS, PRIORITY_LABELS, PRIORITY_COLORS, priorityRank } from './constants'

export const COLORS = {
  green:  { label: 'Green',  color: 'var(--finance)',  tint: 'var(--finance-tint)' },
  blue:   { label: 'Blue',   color: 'var(--career)',   tint: 'var(--career-tint)' },
  violet: { label: 'Violet', color: 'var(--business)', tint: 'var(--business-tint)' },
  gold:   { label: 'Gold',   color: 'var(--creative)', tint: 'var(--creative-tint)' },
  rose:   { label: 'Rose',   color: 'var(--personal)', tint: 'var(--personal-tint)' },
}
export const areaStyle = area => COLORS[area?.color] || COLORS.violet

export const HEALTH = {
  on_track: { label: 'On track',     badge: 'badge-success' },
  watch:    { label: 'Keep an eye',  badge: 'badge-warning' },
  stuck:    { label: 'Needs a push', badge: 'badge-danger' },
}

export const STAGES = [['todo', 'To do'], ['doing', 'Doing'], ['waiting', 'Waiting'], ['done', 'Done']]
export const REPEATS = [['', "Doesn't repeat"], ['daily', 'Every day'], ['weekly', 'Every week'], ['fortnightly', 'Every 2 weeks'], ['monthly', 'Every month']]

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
  ['due', 'Due date'], ['label', 'Label'], ['area', 'Area'], [NONE, 'No groups'],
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
        ...group(s.id, showArea ? `${a.name} · ${s.name}` : s.name, t => t.section_id === s.id, { area_id: a.id, section_id: s.id }, areaStyle(a).color), section: s,
      })),
      { ...group(`${a.id}-none`, showArea ? `${a.name} · No section` : 'No section', t => t.area_id === a.id && !t.section_id, { area_id: a.id, section_id: null }, areaStyle(a).color), optional: true },
    ])
  }
  if (by === 'project') {
    return [...projects.map(p => ({ ...group(p.id, p.name, t => t.project_id === p.id, { project_id: p.id }, areaStyle(areas.find(a => a.id === p.area_id)).color), optional: true })),
      group(NONE, 'No project', t => !t.project_id, { project_id: null })]
  }
  if (by === 'priority') {
    return [...PRIORITY_LEVELS.map(p => group(p, PRIORITY_LABELS[p], t => t.priority_level === p, { priority_level: p }, PRIORITY_COLORS[p])),
      group(NONE, 'No priority', t => !t.priority_level, { priority_level: null })]
  }
  if (by === 'owner') {
    return [...members.map(m => group(m.user_id, m.display_name, t => t.owner_id === m.user_id, { owner_id: m.user_id })),
      group(NONE, 'Everyone', t => !t.owner_id, { owner_id: null })]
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
