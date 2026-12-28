import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { Plus } from 'lucide-react'
import { SLOTS, cap, timeText } from '../../lib/food'
import { Pic } from './bits'

export default function Week({ days, today, rows, meals, onOpen }) {
  const [early, setEarly] = useState(false), past = days.filter(d => d < today).length
  const cell = (day, slot) => {
    const r = rows.find(x => x.day === day && x.slot === slot), meal = r?.meal_id && meals.find(m => m.id === r.meal_id), left = r?.kind === 'leftovers'
    const what = `${format(parseISO(day), 'EEEE')} ${slot}`, kind = !r ? 'add' : r.kind === 'out' ? 'out' : left ? 'left' : r.kind === 'own' && !meal ? 'own' : 'meal'
    return (
      <button type="button" key={slot} className={`fd-cell ${kind} ${r && !r.id ? 'draft' : ''}`} aria-label={r ? `${what}: ${left ? 'leftover ' : ''}${r.title}` : `Choose ${what}`} onClick={() => onOpen({ day, slot, row: r })}>
        <em>{cap(slot)}</em>
        {!r ? <Plus size={18} /> : kind === 'meal' ? <><Pic meal={meal} name={r.title} /><span><b>{r.title}</b><small>{timeText(meal?.minutes)}</small></span></> : left ? <><Pic meal={meal} name={r.title} size={17} /><span><small>Leftovers</small><b>{r.title}</b></span></> : <span><b>{r.title}</b></span>}
      </button>
    )
  }
  return (
    <>
      {past > 0 && !early && <button type="button" className="wk-link fd-early" onClick={() => setEarly(true)}>Show earlier this week</button>}
      <div className={`fd-week ${early ? 'early' : ''}`}>
        <div className="fd-names" aria-hidden="true"><i />{SLOTS.map(s => <em key={s}>{cap(s)}</em>)}</div>
        {days.map(d => <section key={d} className={`${d < today ? 'past' : ''} ${d === today ? 'now' : ''}`} aria-label={format(parseISO(d), 'EEEE d MMMM')}><h3>{format(parseISO(d), 'EEE d')}<span>{d === today ? 'Today' : ''}</span></h3>{SLOTS.map(s => cell(d, s))}</section>)}
      </div>
    </>
  )
}
