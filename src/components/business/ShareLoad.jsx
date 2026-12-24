import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { differenceInCalendarDays, format, parseISO } from 'date-fns'
import { useWidgetLayout } from '../../hooks/useWidgetLayout'
import { QUIET_DAYS, toMove, uneven } from '../../lib/businessLoad'
import DueLabel from './DueLabel'

const SHOWN = 4

// When one person has far more on, both hear about it: the busy one can ask for
// help, the other can pick things up. It opens by itself once a week at most,
// and stays as one line on the page in between.
export default function ShareLoad({ space, areas, items, userId, busy, onMove }) {
  const asked = useWidgetLayout(userId, `business:load:${space.id}`) // when it last asked, kept across devices
  const [open, setOpen] = useState(false)
  const gap = uneven(space, items, userId)
  if (!gap || asked.order === undefined) return null
  const last = asked.order?.[0]?.on
  const due = !last || differenceInCalendarDays(new Date(), parseISO(last)) >= QUIET_DAYS
  const { more, less } = gap, mine = more.user_id === userId
  const close = () => { setOpen(false); asked.save([{ id: 'asked', on: format(new Date(), 'yyyy-MM-dd') }]) }
  return <>
    <p className="business-uneven"><span>{mine ? `You have ${more.soon.length} overdue or due soon, ${less.display_name} has ${less.soon.length}.` : `${more.display_name} has ${more.soon.length} overdue or due soon, you have ${less.soon.length}.`}</span>
      <button className="business-more" onClick={() => setOpen(true)}>{mine ? 'Share some' : 'Take some'}</button></p>
    {(open || (due && !busy)) && <Ask gap={gap} mine={mine} areas={areas} onClose={close} onMove={ids => { close(); onMove(ids, less.user_id) }} />}
  </>
}

function Ask({ gap: { more, less }, mine, areas, onClose, onMove }) {
  const [{ tasks, ticked }] = useState(() => toMove({ more, less }, areas))
  const [picked, setPicked] = useState(ticked)
  const [all, setAll] = useState(false)
  const them = mine ? less.display_name : more.display_name, n = picked.length, top = more.soon.length
  const box = useRef(null)
  useEffect(() => box.current?.focus(), [])
  const flip = id => setPicked(p => (p.includes(id) ? p.filter(x => x !== id) : [...p, id]))
  useEffect(() => {
    const esc = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  })
  const bar = (name, stays, moves, now, then) => <>
    <span>{name}</span>
    <div aria-hidden="true"><i style={{ width: `${(stays / top) * 100}%` }} />{moves > 0 && <i className="moving" style={{ width: `${(moves / top) * 100}%` }} />}</div>
    <small>{now}{n > 0 && `, would be ${then}`}</small>
  </>
  return createPortal(
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={box} tabIndex={-1} className="modal business-load" role="dialog" aria-modal="true" aria-labelledby="load-title">
        <h2 id="load-title">{mine ? `You have a lot more on than ${them}` : `${them} has a lot more on than you`}</h2>
        <p>Overdue or due in the next two weeks, across everything you share:</p>
        <div className="business-load-bars">
          {bar(mine ? 'You' : them, top - n, n, top, top - n)}
          {bar(mine ? them : 'You', less.soon.length, n, less.soon.length, less.soon.length + n)}
        </div>
        <h3>{mine ? `Ask ${them} to take any of these?` : 'Could you take any of these?'}</h3>
        {(all ? tasks : tasks.slice(0, SHOWN)).map(t => (
          <label key={t.id}><input type="checkbox" checked={picked.includes(t.id)} onChange={() => flip(t.id)} />
            <span>{t.title}<small>{areas.find(a => a.id === t.area_id)?.name}, <DueLabel item={t} plain /></small></span></label>
        ))}
        {!all && tasks.length > SHOWN && <button className="business-more" onClick={() => setAll(true)}>{tasks.length - SHOWN} more</button>}
        <div className="flex gap-2 wrap" style={{ marginTop: 20 }}>
          <button className="btn btn-business" disabled={!n} onClick={() => onMove(picked)}>{mine ? `Ask ${them} to take ${n || 'some'}` : `Take ${n || 'some'}`}</button>
          <button className="btn btn-ghost" onClick={onClose}>{mine ? "It's fine as it is" : 'Not this week'}</button>
        </div>
        <p className="business-load-note">{mine ? `${them} can say no to any of them. ` : `They become yours straight away and ${them} gets told. `}This won't pop up again for a week.</p>
      </div>
    </div>, document.body)
}
