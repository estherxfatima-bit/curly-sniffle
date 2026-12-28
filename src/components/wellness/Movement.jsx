import { useState } from 'react'
import { format, parseISO, subDays } from 'date-fns'
import { X } from 'lucide-react'
import { MOVES, iso, thisWeek } from '../../lib/wellness'
import { num, useSave } from '../../hooks/useSave'
import { Chips } from '../food/bits'

export const Dots = ({ moves }) => <div className="we-dots">{thisWeek(moves).map(d => <span key={d.day} className={`${d.did ? 'did' : d.plan ? 'plan' : d.rest ? 'rest' : ''} ${d.day === iso(new Date()) ? 'now' : ''}`}><i role="img" aria-label={`${format(parseISO(d.day), 'EEEE')}: ${d.did ? 'moved' : d.plan ? 'planned' : d.rest ? 'rest day' : 'nothing logged'}`} />{format(parseISO(d.day), 'EEEEE')}</span>)}</div>

export default function Movement({ moves, well }) {
  const today = iso(new Date()), [type, setType] = useState(''), [day, setDay] = useState(today), [minutes, setMinutes] = useState(''), [all, setAll] = useState(false), { busy, note, run } = useSave()
  const ahead = day > today, planned = moves.filter(m => m.planned).sort((a, b) => a.log_date.localeCompare(b.log_date)), done = moves.filter(m => !m.planned).sort((a, b) => b.log_date.localeCompare(a.log_date)), name = m => (m.type === 'rest' ? 'Rest day' : m.type)
  const add = () => run(async () => { await well.move({ type: type === 'Rest day' ? 'rest' : type, log_date: day, duration_min: num(minutes), planned: ahead }); setType(''); setMinutes(''); setDay(today) })
  const row = m => <div className="we-move" key={m.id}><p><b>{name(m)}</b><small>{[format(parseISO(m.log_date), 'EEEE d MMMM'), m.duration_min && `${m.duration_min} minutes`, m.notes].filter(Boolean).join(', ')}</small></p>{m.planned && <button type="button" className="btn btn-career" disabled={busy} onClick={() => run(() => well.move({ planned: false, ...(m.log_date > today && { log_date: today }) }, m.id))}>Did it</button>}<button type="button" className="fd-x" aria-label={`Remove ${name(m)}`} disabled={busy} onClick={() => run(() => well.removeMove(m.id))}><X size={16} /></button></div>
  return (
    <div className="mo-split">
      <section className="we-log"><h2>What did you do?</h2>
        <Chips label="Movement" options={[...MOVES, 'Rest day'].map(m => [m, m])} on={type} pick={t => setType(type === t ? '' : t)} />
        {type && <div className="we-when"><Chips label="Day" options={[[today, 'Today'], [iso(subDays(new Date(), 1)), 'Yesterday']]} on={day} pick={setDay} /><input type="date" aria-label="Another day" value={day} onChange={e => e.target.value && setDay(e.target.value)} />{type !== 'Rest day' && <input aria-label="Minutes" inputMode="numeric" placeholder="Minutes" value={minutes} onChange={e => setMinutes(e.target.value.replace(/\D/g, '').slice(0, 3))} />}<button type="button" className="btn btn-career" disabled={busy} onClick={add}>{ahead ? 'Plan it' : 'Log it'}</button></div>}
        {!type && <p className="wk-quiet">Tap one, then pick the day. A day ahead goes in as planned.</p>}{note}
        {planned.length > 0 && <><h3>Planned</h3>{planned.map(row)}</>}
      </section>
      <section><h2>This week</h2><Dots moves={moves} />
        <h3 className="we-lately">Lately</h3>{done.slice(0, all ? 100 : 6).map(row)}{!done.length && <p className="wk-quiet">Nothing logged yet.</p>}{done.length > 6 && <button type="button" className="wk-link" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `See all ${done.length}`}</button>}
      </section>
    </div>
  )
}
