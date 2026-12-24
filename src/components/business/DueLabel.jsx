import { format, parseISO, differenceInCalendarDays } from 'date-fns'
import { dueState } from '../../lib/business'

// short: just the date, as in a table column, red once it's late.
export default function DueLabel({ item, plain, short }) {
  const state = dueState(item)
  if (!state) return null
  const date = parseISO(item.due_date)
  const days = differenceInCalendarDays(date, new Date())
  const day = format(date, date.getFullYear() === new Date().getFullYear() ? 'd MMM' : 'd MMM yyyy')
  const color = state === 'overdue' ? 'var(--danger)' : state === 'soon' ? 'var(--warning)' : 'var(--text-3)'
  if (short) return <span className="business-due" style={{ color }} title={state === 'overdue' ? 'Overdue' : undefined}>{state === 'overdue' && <span className="sr-only">Overdue, </span>}{days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : day}</span>
  const text = state === 'overdue' ? `overdue, was ${format(date, 'd MMM')}`
    : days === 0 ? 'due today'
    : days === 1 ? 'due tomorrow'
    : `due ${date.getFullYear() === new Date().getFullYear() ? format(date, 'EEE d MMM') : day}`
  return <span style={{ color, fontWeight: state === 'later' ? 400 : 600 }}>{!plain && '· '}{text}</span>
}
