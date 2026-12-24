import { format, addDays } from 'date-fns'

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

const iso = d => format(d, 'yyyy-MM-dd')

export function dueState(item, now = new Date()) {
  if (!item.due_date) return null
  if (item.due_date < iso(now)) return 'overdue'
  if (item.due_date <= iso(addDays(now, 3))) return 'soon'
  return 'later'
}

// Pressing = flagged by hand, overdue, or due in the next 3 days.
export function isPressing(item, now = new Date()) {
  if (item.kind !== 'task' || item.done) return false
  return item.pressing || ['overdue', 'soon'].includes(dueState(item, now))
}

export function sortTasks(a, b) {
  const ad = a.due_date || '9999', bd = b.due_date || '9999'
  if (ad !== bd) return ad < bd ? -1 : 1
  if (a.pressing !== b.pressing) return a.pressing ? -1 : 1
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
