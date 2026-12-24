import { buildGroups, byUrgency } from '../../lib/business'
import { nameFor, tasksFor } from '../../lib/customWidgets'
import Bars from './Bars'

const LISTED = 6

// Shows a widget someone made. rows() draws the tasks the same way as every other widget.
export default function CustomWidget({ custom, items, ctx, userId, rows }) {
  const title = nameFor(custom, ctx), tasks = tasksFor(custom, items, userId), done = tasks.filter(t => t.done).length
  const share = tasks.length ? Math.round((done / tasks.length) * 100) : 0
  return (
    <section className="card" aria-label={title}>
      <h3 className="mb-2">{title}</h3>
      {custom.show === 'number' && <p className="business-big-number">{tasks.length}<small>{tasks.length === 1 ? 'task' : 'tasks'}</small></p>}
      {custom.show !== 'number' && tasks.length === 0 && <p style={{ fontSize: 14, padding: '4px 0' }}>Nothing matches at the moment.</p>}
      {custom.show === 'list' && tasks.length > 0 && rows([...tasks].sort(byUrgency), LISTED)}
      {custom.show === 'progress' && tasks.length > 0 && <>
        <p className="business-big-number">{share}%<small>{done} of {tasks.length} done</small></p>
        <div className="business-meter"><i style={{ width: `${share}%` }} /></div>
      </>}
      {custom.show === 'bars' && tasks.length > 0 && <Bars rows={buildGroups(custom.by, tasks, ctx).filter(g => g.tasks.length).map(g => ({ key: g.key, name: g.name, value: g.tasks.length }))} />}
    </section>
  )
}
