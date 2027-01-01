import { useRef, useState } from 'react'
import { addDays, addMonths, differenceInCalendarDays, format, isSameMonth, parseISO, startOfMonth } from 'date-fns'
import { Check, ChevronLeft, ChevronRight, Plus, Sparkles } from 'lucide-react'
import { KINDS, bands, inOrder, iso, monthWeeks, onDays, wearing } from '../../lib/wellness'
import { useSave } from '../../hooks/useSave'
import { HabitPicture } from '../shared/Drawn'
import { Side } from '../money/bits'
import { LookCard, LookForm } from './Look'

const colour = kind => KINDS.find(([k]) => k === kind)?.[1] || KINDS.at(-1)[1]
const Mark = ({ r, size = 18 }) => <i className="bc-mark" aria-hidden="true">{r.emoji ? <HabitPicture emoji={r.emoji} size={size} /> : <Sparkles size={size - 3} />}</i>
// Which day of the week a long look was picked up by, so it moves by as much as you drag it.
const grabbed = e => { const { left, width } = e.currentTarget.parentElement.getBoundingClientRect(); return Math.min(6, Math.max(0, Math.floor(((e.clientX - left) / width) * 7))) }
const SAYS = { done: 'done', due: 'due', planned: 'planned', later: 'comes round again' }

function Day({ day, today, looks, marks, routines, busy, act, onLook, onRoutine, onPlan, onClose }) {
  const on = looks.filter(l => l.starts <= day && (l.ends || l.starts) >= day), free = routines.filter(r => !marks.some(m => m.r.id === r.id && m.is !== 'later'))
  return (
    <Side title={format(parseISO(day), 'EEEE d MMMM')} onClose={onClose}>
      <div className="fd-recipe bc-day">
        {on.map(l => <button type="button" className="bc-row" key={l.id} onClick={() => onLook(l)}>{l.pictures[0] ? <img src={l.pictures[0]} alt="" /> : <i style={{ background: colour(l.kind) }} />}<span><b>{l.title}</b><small>{wearing(l, day) || l.kind}</small></span></button>)}
        {marks.map(({ r, is }) => <div className="bc-row" key={r.id}><button type="button" onClick={() => onRoutine(r)}><Mark r={r} size={24} /><span><b>{r.name}</b><small>{SAYS[is][0].toUpperCase() + SAYS[is].slice(1)}</small></span></button>{is === 'done' ? <button type="button" className="wk-link" disabled={busy} onClick={() => act.undone(r, day)}>Didn’t do it</button> : day === today ? <button type="button" className="btn btn-career" disabled={busy} onClick={() => act.did(r, day)}>Done</button> : is === 'planned' && <button type="button" className="wk-link" disabled={busy} onClick={() => act.plan(r, null)}>Take it off</button>}</div>)}
        {!on.length && !marks.length && <p className="wk-quiet">Nothing here yet.</p>}
        <button type="button" className="btn btn-career" onClick={onPlan}><Plus size={17} aria-hidden="true" />{day < today ? 'Add a look' : 'Plan a look'}</button>
        {day >= today && free.length > 0 && <section><h3>Put a routine on this day</h3><div className="fd-chips">{free.map(r => <button type="button" key={r.id} disabled={busy} onClick={() => act.plan(r, day)}>{r.name}</button>)}</div></section>}
        {day <= today && free.length > 0 && <section><h3>{day === today ? 'Did one today?' : 'Did one of these?'}</h3><div className="fd-chips">{free.map(r => <button type="button" key={r.id} disabled={busy} onClick={() => act.did(r, day)}>{r.name}</button>)}</div></section>}
      </div>
    </Side>
  )
}

// Looks run across the days you have them. Routines sit on the day they're due,
// and fade when they're only a guess at the next time round.
export default function BeautyCalendar({ data, well, me, onRoutine, onAddRoutine, onUndo }) {
  const today = iso(new Date()), [month, setMonth] = useState(() => startOfMonth(new Date())), [open, setOpen] = useState(null), { busy, note, run } = useSave(), drag = useRef(null), [over, setOver] = useState(null)
  const weeks = monthWeeks(month), looks = data.looks.filter(l => l.starts), ideas = data.looks.filter(l => !l.starts), marks = onDays(data.routines, weeks[0][0], weeks.at(-1)[6], today), ask = inOrder(data.routines).filter(x => x.s.state === 'ask')
  const now = looks.filter(l => l.ends && l.starts <= today && l.ends >= today), look = open?.look && data.looks.find(l => l.id === open.look), close = () => setOpen(null)
  const change = (says, r, patch) => run(async () => { const was = { last_done_date: r.last_done_date, planned_for: r.planned_for, done_dates: r.done_dates }; await well.routine(patch, r.id); onUndo({ says, back: () => well.routine(was, r.id) }) })
  const act = {
    plan: (r, day) => change(day ? `${r.name} planned for ${format(parseISO(day), 'd MMMM')}.` : `${r.name} is back to its usual day.`, r, { planned_for: day }),
    did: (r, day) => change(`${r.name} done.`, r, r.last_done_date && day < r.last_done_date ? { done_dates: [...new Set([...r.done_dates, day])] } : { last_done_date: day }),
    undone: (r, day) => { const rest = r.done_dates.filter(d => d !== day).sort(); change(`${r.name} taken off ${format(parseISO(day), 'd MMMM')}.`, r, day === r.last_done_date ? { last_done_date: rest.at(-1) || null, done_dates: rest } : { done_dates: rest }) },
  }
  const move = (l, starts) => run(async () => { const was = { starts: l.starts, ends: l.ends }; await well.look({ starts, ends: l.ends && l.starts ? iso(addDays(parseISO(starts), differenceInCalendarDays(parseISO(l.ends), parseISO(l.starts)))) : null }, l.id); onUndo({ says: `${l.title} moved to ${format(parseISO(starts), 'd MMMM')}.`, back: () => well.look(was, l.id) }) })
  const drop = day => { const d = drag.current; drag.current = null; setOver(null); if (!d) return; if (d.look) { const to = d.from ? iso(addDays(parseISO(d.look.starts), differenceInCalendarDays(parseISO(day), parseISO(d.from)))) : day; if (d.look.starts !== to) move(d.look, to) } else if (day >= today) act.plan(d.r, day) }
  const held = x => ({ draggable: true, onDragStart: e => { drag.current = x.week ? { ...x, from: x.week[grabbed(e)] } : x; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', '') }, onDragEnd: () => { drag.current = null; setOver(null) } })
  const list = [...looks.filter(l => l.starts <= iso(addDays(addMonths(month, 1), -1)) && (l.ends || l.starts) >= iso(month)).map(l => ({ day: l.starts, l })), ...marks.filter(m => isSameMonth(parseISO(m.day), month))].sort((a, b) => a.day.localeCompare(b.day))
  return (
    <div className="bc">
      {note}
      {now.map(l => { const all = differenceInCalendarDays(parseISO(l.ends), parseISO(l.starts)), n = differenceInCalendarDays(parseISO(today), parseISO(l.starts)); return <button type="button" className="bc-now" key={l.id} onClick={() => setOpen({ look: l.id })}>{l.pictures[0] ? <img src={l.pictures[0]} alt="" /> : <i style={{ background: colour(l.kind) }} />}<span><small>Right now</small><b>{l.title}</b><small>{wearing(l, today)}</small><em aria-hidden="true"><u style={{ width: `${Math.min(100, Math.round((n / all) * 100))}%` }} /></em></span></button> })}
      {ask.length > 0 && <p className="bc-ask"><span>{ask.length === 1 ? 'This needs' : 'These need'} a date:</span>{ask.map(({ r }) => <button type="button" key={r.id} {...held({ r })} onClick={() => onRoutine(r)}><Mark r={r} />{r.name}</button>)}</p>}
      <div className="bc-top"><h2>{format(month, 'MMMM yyyy')}</h2><span><button type="button" aria-label="The month before" onClick={() => setMonth(addMonths(month, -1))}><ChevronLeft size={21} /></button>{!isSameMonth(month, new Date()) && <button type="button" className="wk-link" onClick={() => setMonth(startOfMonth(new Date()))}>This month</button>}<button type="button" aria-label="The month after" onClick={() => setMonth(addMonths(month, 1))}><ChevronRight size={21} /></button></span><button type="button" className="btn btn-career" onClick={() => setOpen({ form: true, day: today })}>Plan a look</button></div>
      <div className="bc-month">
        <div className="bc-names" aria-hidden="true">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => <span key={d}>{d}</span>)}</div>
        {weeks.map(week => { const rows = bands(looks, week), lanes = Math.max(0, ...rows.map(x => x.lane + 1)); return (
          <div className="bc-week" key={week[0]} style={{ gridTemplateRows: `var(--num) ${lanes ? `repeat(${lanes}, auto) ` : ''}1fr` }}>
            {week.map((day, i) => <button type="button" key={day} className={`bc-cell${isSameMonth(parseISO(day), month) ? '' : ' out'}${day === today ? ' today' : ''}${over === day ? ' over' : ''}`} style={{ gridColumn: i + 1 }} aria-label={format(parseISO(day), 'EEEE d MMMM')} onClick={() => setOpen({ on: day })} onDragOver={e => { if (drag.current && (drag.current.look || day >= today)) { e.preventDefault(); if (over !== day) setOver(day) } }} onDrop={e => { e.preventDefault(); drop(day) }}><span>{format(parseISO(day), 'd')}</span></button>)}
            {rows.map(({ l, from, to, lane, first, last }) => <button type="button" key={l.id} className={`bc-band${first ? ' first' : ''}${last ? ' last' : ''}`} style={{ gridColumn: `${from + 1} / ${to + 2}`, gridRow: lane + 2, background: colour(l.kind) }} {...held({ look: l, week })} onClick={() => setOpen({ look: l.id })}>{l.pictures[0] && <img src={l.pictures[0]} alt="" draggable={false} />}<span>{l.title}</span></button>)}
            {week.map((day, i) => <div className="bc-items" key={day} style={{ gridColumn: i + 1, gridRow: lanes + 2 }}>
              {looks.filter(l => !l.ends && l.starts === day).map(l => <button type="button" key={l.id} className="bc-one" style={{ background: colour(l.kind) }} {...held({ look: l })} onClick={() => setOpen({ look: l.id })}>{l.pictures[0] && <img src={l.pictures[0]} alt="" draggable={false} />}<span>{l.title}</span></button>)}
              {marks.filter(m => m.day === day).map(({ r, is }) => <button type="button" key={r.id} className={`bc-do ${is}`} aria-label={`${r.name}, ${SAYS[is]}`} {...(is === 'due' || is === 'planned' ? held({ r }) : {})} onClick={() => (is === 'later' ? setOpen({ on: day }) : onRoutine(r))}>{is === 'done' ? <i className="bc-mark"><Check size={14} strokeWidth={3} /></i> : <Mark r={r} />}<span>{r.name}</span></button>)}
            </div>)}
          </div>) })}
      </div>
      <div className="bc-list">{list.map(x => <button type="button" className="bc-row" key={x.l ? x.l.id : `${x.r.id}${x.day}`} onClick={() => (x.l ? setOpen({ look: x.l.id }) : setOpen({ on: x.day }))}>{x.l ? (x.l.pictures[0] ? <img src={x.l.pictures[0]} alt="" /> : <i style={{ background: colour(x.l.kind) }} />) : <Mark r={x.r} size={22} />}<span><b>{x.l ? x.l.title : x.r.name}</b><small>{format(parseISO(x.day), 'EEE d MMM')}{x.l ? (x.l.ends ? ` to ${format(parseISO(x.l.ends), 'd MMM')}` : '') : `, ${SAYS[x.is]}`}</small></span></button>)}</div>
      <section className="bc-ideas"><div><h2>Ideas</h2><button type="button" className="wk-link" onClick={() => setOpen({ form: true })}>Save an idea</button></div>
        {ideas.length ? <div>{ideas.map(l => <button type="button" key={l.id} {...held({ look: l })} onClick={() => setOpen({ look: l.id })}>{l.pictures[0] ? <img src={l.pictures[0]} alt="" draggable={false} /> : <i style={{ background: colour(l.kind) }} />}<b>{l.title}</b><small>{l.kind}</small></button>)}</div> : <p className="wk-quiet">Hairstyles, nails, anything you want to try. Add a photo or a Pinterest link now, and give it a day later.</p>}
      </section>
      {!data.routines.length && <p className="wk-quiet">Wash day, wax or nails can show here too. <button type="button" className="wk-link" onClick={onAddRoutine}>Add a routine</button></p>}

      {open?.on && <Day day={open.on} today={today} looks={looks} marks={marks.filter(m => m.day === open.on)} routines={data.routines} busy={busy} act={act} onLook={l => setOpen({ look: l.id })} onRoutine={r => { close(); onRoutine(r) }} onPlan={() => setOpen({ form: true, day: open.on })} onClose={close} />}
      {open?.form && <LookForm look={open.edit} day={open.day} me={me} onSave={row => well.look(row, open.edit?.id)} onClose={close} />}
      {look && <LookCard key={look.id} look={look} today={today} onSave={well.look} onEdit={() => setOpen({ form: true, edit: look })} onAgain={() => run(async () => { const x = await well.look({ title: look.title, kind: look.kind, pictures: look.pictures, note: look.note }); setOpen({ look: x.id }) })} onDelete={well.removeLook} onClose={close} />}
    </div>
  )
}
