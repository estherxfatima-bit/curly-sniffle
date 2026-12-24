import { format, parseISO, differenceInCalendarDays } from 'date-fns'
import { dueState } from '../../lib/business'

export default function DueLabel({ item, plain }) {
  const state = dueState(item)
  if (!state) return null
  const date = parseISO(item.due_date)
  const days = differenceInCalendarDays(date, new Date())
  const text = state === 'overdue' ? `overdue, was ${format(date, 'd MMM')}`
    : days === 0 ? 'due today'
    : days === 1 ? 'due tomorrow'
    : `due ${format(date, date.getFullYear() === new Date().getFullYear() ? 'EEE d MMM' : 'd MMM yyyy')}`
  const color = state === 'overdue' ? 'var(--danger)' : state === 'soon' ? 'var(--warning)' : 'var(--text-3)'
  return <span style={{ color, fontWeight: state === 'later' ? 400 : 600 }}>{!plain && '· '}{text}</span>
}
