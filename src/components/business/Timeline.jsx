import { useState, useRef, useEffect } from 'react'
import { parseISO, addDays, differenceInCalendarDays as diff, format, startOfMonth, addMonths, startOfWeek, addWeeks, startOfDay } from 'date-fns'
import { areaStyle, dueState } from '../../lib/business'

const ROW = 38, HEAD = 30
const ZOOM = { weeks: 26, months: 7 } // pixels per day

// Bars run from start date to due date. A line joins a task to whatever it's
// waiting for, and turns red when the dates don't work.
export default function Timeline({ tasks, allItems, blockers, areaOf, onEdit }) {
  const [zoom, setZoom] = useState('weeks')
  const scroller = useRef(null)
  const px = ZOOM[zoom]
  const today = startOfDay(new Date())
  const dated = tasks.filter(t => (t.due_date || t.start_date) && !t.done)
    .map(t => ({ ...t, from: parseISO(t.start_date || t.due_date), to: parseISO(t.due_date || t.start_date) }))
    .sort((a, b) => a.from - b.from || a.to - b.to)
  const undated = tasks.filter(t => !t.due_date && !t.start_date && !t.done)
  const start = addDays(dated.reduce((m, t) => (t.from < m ? t.from : m), today), -4)
  const end = addDays(dated.reduce((m, t) => (t.to > m ? t.to : m), addDays(today, 21)), 12)
  const x = d => diff(d, start) * px
  const width = x(end)
  const todayX = x(today)

  useEffect(() => { if (scroller.current) scroller.current.scrollLeft = Math.max(0, todayX - 40) }, [zoom, todayX])

  const ticks = []
  for (let d = zoom === 'weeks' ? startOfWeek(start, { weekStartsOn: 1 }) : startOfMonth(start); d <= end; d = zoom === 'weeks' ? addWeeks(d, 1) : addMonths(d, 1)) {
    if (d >= start) ticks.push(d)
  }
  const index = Object.fromEntries(dated.map((t, i) => [t.id, i]))
  const links = blockers.filter(b => b.item_id in index && b.blocked_by in index).map(b => {
    const a = dated[index[b.blocked_by]], t = dated[index[b.item_id]]
    const clash = a.to > t.to || (t.start_date && a.to > t.from)
    return { key: `${b.item_id}${b.blocked_by}`, clash, x1: x(a.to) + px, y1: index[a.id] * ROW + ROW / 2, x2: x(t.from), y2: index[t.id] * ROW + ROW / 2 }
  })
  const hidden = blockers.some(b => b.item_id in index && !(b.blocked_by in index) && allItems.find(i => i.id === b.blocked_by && !i.done))

  return (
    <>
      <div className="flex gap-1 mb-2" role="group" aria-label="Zoom">
        {['weeks', 'months'].map(z => <button key={z} className={`btn btn-xs ${zoom === z ? 'btn-business' : 'btn-ghost'}`} aria-pressed={zoom === z} onClick={() => setZoom(z)}>{z === 'weeks' ? 'Weeks' : 'Months'}</button>)}
      </div>
      {dated.length === 0 ? <p style={{ fontSize: 13, fontStyle: 'italic', padding: '8px 0' }}>Add dates to tasks to see them here.</p> : (
        <div ref={scroller} style={{ overflowX: 'auto', border: '1px solid var(--border)', borderRadius: 'var(--radius)' }}>
          <div style={{ display: 'flex', width: 'max-content' }}>
            <div className="timeline-names" style={{ position: 'sticky', left: 0, zIndex: 5, background: 'var(--card-bg)', borderRight: '1px solid var(--border)', paddingTop: HEAD }}>
              {dated.map(t => (
                <button key={t.id} onClick={() => onEdit(t)} title={t.title} style={{ display: 'block', width: '100%', height: ROW, padding: '0 10px', textAlign: 'left', fontSize: 12, color: 'var(--text)', background: 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</button>
              ))}
            </div>
            <div style={{ position: 'relative', width, height: HEAD + dated.length * ROW }}>
              {ticks.map(d => (
                <div key={+d} style={{ position: 'absolute', left: x(d), top: 0, bottom: 0, borderLeft: '1px solid var(--border)' }}>
                  <span style={{ fontSize: 11, color: 'var(--text-3)', paddingLeft: 5, whiteSpace: 'nowrap' }}>{format(d, zoom === 'weeks' ? 'd MMM' : 'MMM yyyy')}</span>
                </div>
              ))}
              <div title="Today" style={{ position: 'absolute', left: todayX + px / 2, top: HEAD - 6, bottom: 0, borderLeft: '2px solid var(--danger)', opacity: 0.6 }} />
              <svg width={width} height={dated.length * ROW} style={{ position: 'absolute', top: HEAD, left: 0, pointerEvents: 'none' }} aria-hidden="true">
                {links.map(l => {
                  const mid = Math.max(l.x1 + 6, l.x2 - 8)
                  return <path key={l.key} fill="none" strokeWidth="1.5" stroke={l.clash ? 'var(--danger)' : 'var(--text-3)'} d={`M${l.x1} ${l.y1} H${mid} V${l.y2} H${l.x2}`} />
                })}
              </svg>
              {dated.map((t, i) => {
                const { color } = areaStyle(areaOf(t))
                const late = dueState(t) === 'overdue'
                const label = `${t.title}, ${format(t.from, 'd MMM')}${+t.from !== +t.to ? ` to ${format(t.to, 'd MMM')}` : ''}${late ? ', overdue' : ''}`
                return t.is_milestone && !t.start_date ? (
                  <button key={t.id} onClick={() => onEdit(t)} aria-label={`Milestone: ${label}`} title={label} style={{ position: 'absolute', left: x(t.to) + px / 2 - 7, top: HEAD + i * ROW + ROW / 2 - 7, width: 14, height: 14, padding: 0, transform: 'rotate(45deg)', borderRadius: 2, background: color }} />
                ) : (
                  <button key={t.id} onClick={() => onEdit(t)} aria-label={label} title={label} style={{ position: 'absolute', left: x(t.from) + 1, width: Math.max((diff(t.to, t.from) + 1) * px - 2, 8), top: HEAD + i * ROW + 10, height: ROW - 20, padding: 0, borderRadius: 5, background: color, outline: late ? '2px solid var(--danger)' : 'none', outlineOffset: 1 }} />
                )
              })}
            </div>
          </div>
        </div>
      )}
      <p style={{ fontSize: 11, color: 'var(--text-3)', marginTop: 8 }}>Red line down: today. Diamond: milestone. A joining line means one waits for the other, and it turns red if the dates clash.{hidden && ' Some tasks are waiting on something with no date.'}</p>
      {undated.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <h4 style={{ color: 'var(--text-2)' }}>No dates yet</h4>
          <div className="flex gap-2 wrap" style={{ marginTop: 6 }}>
            {undated.map(t => <button key={t.id} className="btn btn-xs btn-ghost" style={{ whiteSpace: 'normal', lineHeight: 1.35, textAlign: 'left' }} onClick={() => onEdit(t)}>{t.title}</button>)}
          </div>
        </div>
      )}
    </>
  )
}
