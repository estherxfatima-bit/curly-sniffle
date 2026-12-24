import { format, addDays } from 'date-fns'

export const AREAS = [
  { id: 'cleaning', label: 'Cleaning',      color: 'var(--finance)',  tint: 'var(--finance-tint)' },
  { id: 'airbnb',   label: 'Airbnb',        color: 'var(--career)',   tint: 'var(--career-tint)' },
  { id: 'company',  label: 'Money & admin', color: 'var(--business)', tint: 'var(--business-tint)' },
]
export const AREA_BY_ID = Object.fromEntries(AREAS.map(a => [a.id, a]))

export const HEALTH = {
  on_track: { label: 'On track',      badge: 'badge-success' },
  watch:    { label: 'Keep an eye',   badge: 'badge-warning' },
  stuck:    { label: 'Needs a push',  badge: 'badge-danger' },
}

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
