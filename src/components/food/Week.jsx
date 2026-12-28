import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { Plus } from 'lucide-react'
import { SLOTS, cap, dishText, prepList, readLine, timeText } from '../../lib/food'
import { Pic } from './bits'

// What to make on cook day, and what won't last in the fridge.
export function Prep({ rows, meals, monday, on, today }) {
  const list = prepList(rows, meals, monday, on)
  if (!list.length) return null
  const day = list.map(x => x.cooked).sort()[0], names = l => (l.length === 1 ? format(parseISO(l[0]), 'EEEE') : `${format(parseISO(l[0]), 'EEEE')} onwards`)
  return (
    <section className="fd-prep">
      <h2>{day === today ? 'Cook today' : day > today ? `Cook on ${format(parseISO(day), 'EEEE d MMMM')}` : 'Cooked in one go'}</h2>
      <div>{list.map(x => <p key={x.id}><Pic meal={x.meal} name={x.name} size={18} /><span><b>{x.name}</b>{x.portions} portion{x.portions === 1 ? '' : 's'}{x.late.length > 0 && <small>{names(x.late)}: freeze it, or make it fresh</small>}</span></p>)}</div>
    </section>
  )
}

export default function Week({ days, today, rows, meals, bulk, on, monday, onOpen }) {
  const [early, setEarly] = useState(false), past = days.filter(d => d < today).length, prep = bulk ? prepList(rows, meals, monday, on) : [], frozen = prep.flatMap(x => x.late.map(d => `${d}/${x.slot}`)), made = prep.flatMap(x => x.days.filter(d => d > x.cooked).map(d => `${d}/${x.slot}`))
  const cell = (day, slot) => {
    const r = rows.find(x => x.day === day && x.slot === slot), meal = r?.meal_id && meals.find(m => m.id === r.meal_id), left = r?.kind === 'leftovers' || made.includes(`${day}/${slot}`)
    const plus = r?.extras?.length ? <small className="fd-plus">with {r.extras.map(x => readLine(x).name.toLowerCase()).join(', ')}</small> : null, what = `${format(parseISO(day), 'EEEE')} ${slot}`, kind = !r ? 'add' : r.kind === 'out' ? 'out' : left ? 'left' : r.kind === 'own' && !meal ? 'own' : 'meal'
    return (
      <button type="button" key={slot} className={`fd-cell ${kind} ${r && !r.id ? 'draft' : ''}`} aria-label={r ? `${what}: ${dishText(r)}` : `Choose ${what}`} onClick={() => onOpen({ day, slot, row: r })}>
        <em>{cap(slot)}</em>
        {!r ? <Plus size={18} /> : kind === 'meal' ? <><Pic meal={meal} name={r.title} /><span><b>{r.title}</b>{plus || <small>{timeText(meal?.minutes)}</small>}</span></> : left ? <><Pic meal={meal} name={r.title} size={17} /><span><small>{!bulk ? 'Leftovers' : frozen.includes(`${day}/${slot}`) ? 'From the freezer' : 'Already made'}</small><b>{r.title}</b>{plus}</span></> : <span><b>{r.title}</b>{plus}</span>}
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
