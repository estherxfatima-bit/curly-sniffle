import { format, addDays } from 'date-fns'
import { guessRole, roleOn, rolesOf } from './businessRoles'
import { sortTasks } from './business'

// Whether one person has far more on than the other. Only what's overdue or due
// soon counts, across the whole company, so jobs months away don't tip it.
// Milestones are dates to reach, not work someone can hand over.
const SOON_DAYS = 14, TIMES = 2, AT_LEAST = 4
export const QUIET_DAYS = 7

export function loadOf(space, items, now = new Date()) {
  const until = format(addDays(now, SOON_DAYS), 'yyyy-MM-dd')
  const soon = items.filter(t => t.space_id === space.id && t.kind === 'task' && !t.done && !t.is_milestone && t.due_date && t.due_date <= until)
  return space.members.map(m => ({ ...m, soon: soon.filter(t => t.owner_id === m.user_id) })).sort((a, b) => b.soon.length - a.soon.length)
}

// { more, less } when it's lopsided and this person is one of the two, or null.
export function uneven(space, items, userId) {
  if (space.members.length < 2) return null
  const load = loadOf(space, items), more = load[0], less = load.at(-1), gap = more.soon.length - less.soon.length
  if (gap < AT_LEAST || more.soon.length < less.soon.length * TIMES) return null
  return userId === more.user_id || userId === less.user_id ? { more, less } : null
}

// Who a task sounds like it's for, from who does what in its business.
export function likelyFor(area, task) {
  const roles = rolesOf(area)
  return (roleOn(roles, task.labels) || guessRole(roles, task.title))?.owner_id || null
}

// What could move across: the best fits first, and enough of those ticked to
// even things out. Work already started, or that's clearly the busy person's, goes last.
export function toMove({ more, less }, areas) {
  const rank = t => {
    const who = likelyFor(areas.find(a => a.id === t.area_id), t)
    return (who === less.user_id ? 0 : who === more.user_id ? 2 : 1) + (t.stage === 'doing' ? 3 : 0)
  }
  const list = more.soon.filter(t => !t.asked_by).map(task => ({ task, rank: rank(task) })).sort((a, b) => a.rank - b.rank || sortTasks(a.task, b.task))
  const half = Math.floor((more.soon.length - less.soon.length) / 2)
  return { tasks: list.map(x => x.task), ticked: list.filter(x => x.rank === 0).slice(0, half).map(x => x.task.id) }
}
