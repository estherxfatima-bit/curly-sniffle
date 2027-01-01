import { useRef, useState } from 'react'
import { addMonths, format, isSameMonth, parseISO, startOfMonth } from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { monthWeeks } from '../../lib/wellness'
import { colourOf, onCalendar, stageOf } from '../../lib/content'
import { useSave } from '../../hooks/useSave'
import { Side } from '../money/bits'

const SAYS = { posted: 'Posted', post: 'Post', film: 'Film' }

// When you're filming and posting, a month at a time.
export default function Plan({ d, person, today, act, onOpen, onBatches }) {
  const [month, setMonth] = useState(() => startOfMonth(new Date())), [day, setDay] = useState(null), [over, setOver] = useState(null), held = useRef(null), { busy, note, run } = useSave()
  const weeks = monthWeeks(month), marks = onCalendar(d.ideas, d.batches, person), free = d.ideas.filter(i => !i.post_on && stageOf(i) !== 'posted')
  const put = (i, key, to) => run(() => act.change(i.id, { [key]: to }))
  const drop = to => { const m = held.current; held.current = null; setOver(null); if (m && to >= today) put(m.i, m.is === 'film' ? 'film_on' : 'post_on', to) }
  const drag = m => ({ draggable: true, onDragStart: e => { held.current = m; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', '') }, onDragEnd: () => { held.current = null; setOver(null) } })
  const tap = m => (m.b ? onBatches() : onOpen(m.i, m.is === 'film' ? 'film' : undefined)), name = m => (m.b ? m.b.name : m.i.title), key = m => `${m.is}${(m.b || m.i).id}${m.day}${m.when || ''}`
  const inMonth = marks.filter(m => isSameMonth(parseISO(m.day), month)).sort((a, b) => a.day.localeCompare(b.day)), on = marks.filter(m => m.day === day)
  return (
    <div className="bc co-cal">
      {note}
      <div className="bc-top"><h2>{format(month, 'MMMM yyyy')}</h2><span><button type="button" aria-label="The month before" onClick={() => setMonth(addMonths(month, -1))}><ChevronLeft size={21} /></button>{!isSameMonth(month, new Date()) && <button type="button" className="wk-link" onClick={() => setMonth(startOfMonth(new Date()))}>This month</button>}<button type="button" aria-label="The month after" onClick={() => setMonth(addMonths(month, 1))}><ChevronRight size={21} /></button></span></div>
      <div className="bc-month">
        <div className="bc-names" aria-hidden="true">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(x => <span key={x}>{x}</span>)}</div>
        {weeks.map(week => <div className="bc-week" key={week[0]} style={{ gridTemplateRows: 'var(--num) 1fr' }}>
          {week.map((x, k) => <button type="button" key={x} className={`bc-cell${isSameMonth(parseISO(x), month) ? '' : ' out'}${x === today ? ' today' : ''}${over === x ? ' over' : ''}`} style={{ gridColumn: k + 1 }} aria-label={format(parseISO(x), 'EEEE d MMMM')} onClick={() => setDay(x)} onDragOver={e => { if (held.current && x >= today) { e.preventDefault(); if (over !== x) setOver(x) } }} onDrop={e => { e.preventDefault(); drop(x) }}><span>{format(parseISO(x), 'd')}</span></button>)}
          {week.map((x, k) => <div className="bc-items" key={x} style={{ gridColumn: k + 1, gridRow: 2 }}>{marks.filter(m => m.day === x).map(m => <button type="button" key={key(m)} className={`co-mark ${m.is}`} style={{ '--c': m.b ? 'var(--text-2)' : colourOf(d.topics, m.i.pillar) }} {...(m.b || m.is === 'posted' ? {} : drag(m))} aria-label={`${SAYS[m.is]}: ${name(m)}`} onClick={() => tap(m)}><small>{SAYS[m.is]}</small><b>{name(m)}</b></button>)}</div>)}
        </div>)}
      </div>
      <div className="bc-list">{inMonth.map(m => <button type="button" className="bc-row" key={key(m)} onClick={() => tap(m)}><span><b>{name(m)}</b><small>{SAYS[m.is]}, {format(parseISO(m.day), 'EEE d MMM')}</small></span></button>)}</div>
      {free.length > 0 && <section className="co-free"><h2>No day to post yet</h2><p className="wk-quiet">Tap a day above to add one<span>, or drag it there</span>.</p><div>{free.map(i => <button type="button" key={i.id} {...drag({ i, is: 'post' })} style={{ '--c': colourOf(d.topics, i.pillar) }} onClick={() => onOpen(i)}>{i.title}</button>)}</div></section>}
      {day && <Side title={format(parseISO(day), 'EEEE d MMMM')} onClose={() => setDay(null)}>
        <div className="fd-recipe co-day">
          {on.map(m => <div className="bc-row" key={key(m)}><button type="button" onClick={() => tap(m)}><span><b>{name(m)}</b><small>{SAYS[m.is]}{m.when ? `, ${m.when.toLowerCase()}` : ''}</small></span></button>{!m.b && m.is !== 'posted' && <button type="button" className="wk-link" disabled={busy} onClick={() => put(m.i, m.is === 'film' ? 'film_on' : 'post_on', null)}>Take off</button>}</div>)}
          {!on.length && <p className="wk-quiet">Nothing here yet.</p>}
          {day >= today && free.length > 0 && <section><h3>Post on this day</h3><div className="fd-chips">{free.map(i => <button type="button" key={i.id} disabled={busy} onClick={() => put(i, 'post_on', day)}>{i.title}</button>)}</div></section>}
          {note}
        </div>
      </Side>}
    </div>
  )
}
