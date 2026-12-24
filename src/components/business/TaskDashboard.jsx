import { format, startOfWeek, addWeeks, addDays, parseISO } from 'date-fns'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { areaStyle, dueState } from '../../lib/business'
import { PRIORITY_LEVELS, PRIORITY_LABELS, PRIORITY_COLORS } from '../../lib/constants'

const WEEKS = 8

// Charts drawn straight from the tasks showing, so they follow the filters above.
export default function TaskDashboard({ tasks, sections, areas, members, showArea }) {
  const open = tasks.filter(t => !t.done)
  const done = tasks.filter(t => t.done)
  const overdue = open.filter(t => dueState(t) === 'overdue')
  const today = format(new Date(), 'yyyy-MM-dd'), in7 = format(addDays(new Date(), 7), 'yyyy-MM-dd')
  const next7 = open.filter(t => t.due_date >= today && t.due_date <= in7)
  const share = tasks.length ? Math.round((done.length / tasks.length) * 100) : 0

  const progress = [
    ...sections.filter(s => areas.some(a => a.id === s.area_id)).map(s => {
      const area = areas.find(a => a.id === s.area_id)
      return { key: s.id, name: showArea ? `${area.name} · ${s.name}` : s.name, color: areaStyle(area).color, all: tasks.filter(t => t.section_id === s.id) }
    }),
    ...areas.map(a => ({ key: a.id, name: showArea ? `${a.name} · No section` : 'No section', color: areaStyle(a).color, all: tasks.filter(t => t.area_id === a.id && !t.section_id) })),
  ].filter(r => r.all.length).map(r => ({ ...r, done: r.all.filter(t => t.done).length, total: r.all.length }))

  const people = [...members.map(m => [m.display_name, open.filter(t => t.owner_id === m.user_id)]), ['No owner', open.filter(t => !t.owner_id)]]
    .map(([name, list]) => ({ name, count: list.length, note: `${list.filter(t => dueState(t) === 'overdue').length} overdue` }))
  const priorities = [...PRIORITY_LEVELS.map(p => ({ name: PRIORITY_LABELS[p], color: PRIORITY_COLORS[p], count: open.filter(t => t.priority_level === p).length })),
    { name: 'No priority', count: open.filter(t => !t.priority_level).length }]

  const thisWeek = startOfWeek(new Date(), { weekStartsOn: 1 })
  const weeks = Array.from({ length: WEEKS }, (_, i) => {
    const from = addWeeks(thisWeek, i - WEEKS + 1), to = addWeeks(from, 1)
    return { label: format(from, 'd MMM'), count: done.filter(t => t.done_at && parseISO(t.done_at) >= from && parseISO(t.done_at) < to).length }
  })
  const undatedDone = done.filter(t => !t.done_at).length

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 12 }}>
        <Tile value={open.length} label="open" />
        <Tile value={overdue.length} label="overdue" warn={overdue.length > 0} />
        <Tile value={next7.length} label="due in 7 days" />
        <Tile value={`${share}%`} label={`done (${done.length} of ${tasks.length})`} />
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: 24, alignItems: 'start' }}>
        <Panel title="Progress by section">
          {progress.length === 0 && <Empty />}
          {progress.map(r => <Meter key={r.key} name={r.name} value={r.done} max={r.total} color={r.color} text={`${r.done} of ${r.total}`} />)}
        </Panel>
        <div style={{ display: 'grid', gap: 24 }}>
          <Panel title="Open tasks by person"><Bars rows={people} color="var(--business)" /><p style={{ fontSize: 11, color: 'var(--text-3)' }}>This counts tasks. A quick call and a full day's clean each count as one.</p></Panel>
          <Panel title="Open tasks by priority"><Bars rows={priorities} color="var(--text-3)" /></Panel>
          <Panel title="Finished each week">
            {done.length === undatedDone ? <p style={{ fontSize: 13, fontStyle: 'italic' }}>This fills in as you tick tasks off.</p> : <ResponsiveContainer width="100%" height={170}>
              <BarChart data={weeks} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: 'var(--text-3)' }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} width={26} tick={{ fontSize: 11, fill: 'var(--text-3)' }} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: 'var(--bg-2)' }} formatter={v => [v, 'Finished']} labelFormatter={l => `Week of ${l}`} contentStyle={{ background: 'var(--card-bg)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }} itemStyle={{ color: 'var(--text)' }} labelStyle={{ color: 'var(--text-2)' }} />
                <Bar dataKey="count" fill="var(--business)" radius={[4, 4, 0, 0]} maxBarSize={26} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>}
            {undatedDone > 0 && <p style={{ fontSize: 11, color: 'var(--text-3)' }}>{undatedDone} finished tasks were brought in without a date, so they aren't in this chart.</p>}
          </Panel>
        </div>
      </div>
    </div>
  )
}

const Panel = ({ title, children }) => <section aria-label={title} style={{ minWidth: 0 }}><h4 style={{ marginBottom: 10 }}>{title}</h4>{children}</section>
const Empty = () => <p style={{ fontSize: 13, fontStyle: 'italic' }}>Nothing to show yet.</p>

function Tile({ value, label, warn }) {
  return (
    <div style={{ background: 'var(--bg-2)', borderRadius: 'var(--radius)', padding: '12px 14px' }}>
      <p style={{ fontFamily: 'var(--font-serif)', fontSize: 28, fontWeight: 700, lineHeight: 1.1, color: warn ? 'var(--danger)' : 'var(--text)' }}>{value}</p>
      <p style={{ fontSize: 12 }}>{label}</p>
    </div>
  )
}

function Meter({ name, value, max, color, text }) {
  return (
    <div style={{ marginBottom: 11 }}>
      <div className="flex justify-between gap-3" style={{ fontSize: 12, color: 'var(--text-2)', marginBottom: 4 }}><span>{name}</span><span style={{ flexShrink: 0 }}>{text}</span></div>
      <div style={{ height: 8, borderRadius: 4, background: 'var(--bg-3)', overflow: 'hidden' }}><div style={{ height: '100%', width: `${max ? (value / max) * 100 : 0}%`, borderRadius: 4, background: color }} /></div>
    </div>
  )
}

function Bars({ rows, color }) {
  const max = Math.max(1, ...rows.map(r => r.count))
  return rows.map(r => <Meter key={r.name} name={r.name} value={r.count} max={max} color={r.color || color} text={r.note && r.count ? `${r.count}, ${r.note}` : r.count} />)
}
