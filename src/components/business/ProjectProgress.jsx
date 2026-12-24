import { format, parseISO } from 'date-fns'
import { dueState } from '../../lib/business'

const day = d => format(parseISO(d), 'd MMM yyyy')

// Who leads it, its dates, and how much of it is done.
export default function ProjectProgress({ project, items, members, color }) {
  const tasks = items.filter(i => i.project_id === project.id && i.kind === 'task')
  const done = tasks.filter(t => t.done).length
  const late = tasks.filter(t => !t.done && dueState(t) === 'overdue').length
  const share = tasks.length ? (done / tasks.length) * 100 : 0
  const over = project.status !== 'done' && project.due_date && project.due_date < format(new Date(), 'yyyy-MM-dd')
  const dates = project.start_date && project.due_date ? `${day(project.start_date)} to ${day(project.due_date)}`
    : project.due_date ? `ends ${day(project.due_date)}` : project.start_date ? `from ${day(project.start_date)}` : 'no dates'
  return (
    <div>
      <p style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 8 }}>
        {members.find(m => m.user_id === project.owner_id)?.display_name || 'No lead yet'} · <span style={over ? { color: 'var(--danger)', fontWeight: 600 } : undefined}>{dates}</span>
      </p>
      <div style={{ height: 8, borderRadius: 4, background: 'var(--bg-3)', overflow: 'hidden' }}><div style={{ height: '100%', width: `${share}%`, background: color, borderRadius: 4 }} /></div>
      <p style={{ fontSize: 12, marginTop: 6 }}>{tasks.length ? `${done} of ${tasks.length} done` : 'No tasks yet'}{late > 0 && <span style={{ color: 'var(--danger)', fontWeight: 600 }}> · {late} overdue</span>}</p>
    </div>
  )
}
