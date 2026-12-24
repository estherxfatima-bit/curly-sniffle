import { addDays, format } from 'date-fns'
import { involves } from './business'
import { PRIORITY_LABELS } from './constants'

// Widgets someone makes for themselves: which tasks, and how to show them.
// They're saved with that person's layout, so nothing here is shared.
export const SHOWS = [['list', 'List'], ['number', 'Number'], ['bars', 'Bars'], ['progress', 'Progress']]
export const WHENS = [['', 'Any time'], ['overdue', 'Overdue'], ['week', 'Next 7 days'], ['month', 'Next 30 days'], ['none', 'No date']]
export const SPLITS = [['owner', 'Person'], ['area', 'Business'], ['section', 'Section'], ['priority', 'Priority'], ['due', 'Due date'], ['label', 'Label'], ['stage', 'Stage']]
export const BLANK = { title: '', show: 'list', who: '', when: '', priority: '', label: '', area: '', state: 'open', by: 'owner' }

// A few to start from. Each one only fills in the form.
export const IDEAS = [
  ['Overdue, by person', { show: 'bars', when: 'overdue', by: 'owner' }],
  ['My next 7 days', { show: 'list', who: 'me', when: 'week' }],
  ['Nobody has these', { show: 'list', who: 'nobody' }],
  ['Urgent count', { show: 'number', priority: 'urgent' }],
  ['How much is done', { show: 'progress' }],
]

export function tasksFor(w, items, userId, now = new Date()) {
  const day = n => format(addDays(now, n), 'yyyy-MM-dd'), today = day(0)
  const when = {
    overdue: t => t.due_date && t.due_date < today, none: t => !t.due_date,
    week: t => t.due_date >= today && t.due_date <= day(7), month: t => t.due_date >= today && t.due_date <= day(30),
  }[w.when]
  return items.filter(t => t.kind === 'task' &&
    (w.show === 'progress' || t.done === (w.state === 'done')) &&
    (!w.who || (w.who === 'nobody' ? !t.owner_id : involves(t, w.who === 'me' ? userId : w.who))) &&
    (!when || when(t)) &&
    (!w.priority || t.priority_level === w.priority) &&
    (!w.label || t.labels?.includes(w.label)) &&
    (!w.area || t.area_id === w.area))
}

// What it's called if they don't name it, such as "Urgent tasks for Fatima, next 7 days".
export function nameFor(w, { members, areas }) {
  if (w.title.trim()) return w.title.trim()
  const kind = w.show === 'progress' ? '' : w.state === 'done' ? 'finished' : w.when === 'overdue' ? 'overdue' : w.priority || w.label ? '' : 'open'
  const who = w.who === 'nobody' ? 'nobody has' : w.who === 'me' ? 'for me' : w.who && `for ${members.find(m => m.user_id === w.who)?.display_name || 'someone'}`
  const what = [kind, w.priority && PRIORITY_LABELS[w.priority].toLowerCase(), w.label, w.show === 'progress' ? 'tasks done' : 'tasks', w.area && `in ${areas.find(a => a.id === w.area)?.name}`, who,
    w.show === 'bars' && `by ${SPLITS.find(([id]) => id === w.by)[1].toLowerCase()}`].filter(Boolean).join(' ')
  const when = w.when && w.when !== 'overdue' ? `, ${WHENS.find(([id]) => id === w.when)[1].toLowerCase()}` : ''
  return what[0].toUpperCase() + what.slice(1) + when
}
