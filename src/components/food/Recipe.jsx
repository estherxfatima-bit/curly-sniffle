import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { Heart, Minus, Plus } from 'lucide-react'
import { EFFORT, cap, leftoversOf, planDish, timeText } from '../../lib/food'
import { COST, costOf } from '../../lib/foodCost'
import { useSave } from '../../hooks/useSave'
import { Side } from '../money/bits'
import { Chips, Effort, Nutrition, Switch } from './bits'
import { Clip } from './Look'

// A recipe card, and, when it's open from the week, what to do with it there.
export default function Recipe({ meal, row, rows, data, me, food, days, today, cooks, onMore, onEdit, onSwap, onRemove, onRow, onCopy, onClose }) {
  const { busy, note, run } = useSave(), [sure, setSure] = useState(false), mine = meal.user_id === me, taste = data.tastes[meal.id] || {}, extras = row?.extras || []
  const later = row ? leftoversOf(row, rows) : [], cook = row?.kind === 'meal'
  const spots = row ? days.filter(d => d >= today && !rows.some(r => r.day === d && r.slot === row.slot)) : []
  return (
    <Side title={row ? `${format(parseISO(row.day), 'EEEE')} ${row.slot}` : 'Recipe'} onClose={onClose}>
      <div className="fd-recipe">
        <Clip key={meal.id} meal={meal} />
        <div className="fd-title"><h2>{row?.kind === 'leftovers' ? 'Leftover ' : ''}{meal.name}</h2><button type="button" aria-pressed={!!taste.favourite} aria-label="Favourite" disabled={busy} onClick={() => run(() => food.taste(meal.id, { favourite: !taste.favourite }))}><Heart size={22} fill={taste.favourite ? 'currentColor' : 'none'} /></button></div>
        <p className="wk-quiet">{[(meal.meals || []).map((m, i) => (i ? m : cap(m))).join(', '), timeText(meal.minutes), meal.serves && `serves ${meal.serves}`, !mine && `${data.names[meal.user_id] || 'Your partner'}’s recipe`].filter(Boolean).join(' · ')}</p>
        {mine ? <Chips label="Effort" options={Object.entries(EFFORT).map(([n, name]) => [Number(n), name])} on={meal.effort} pick={effort => run(() => food.saveMeal({ effort }, meal.id))} /> : <Effort level={meal.effort} />}
        <div className="fd-by"><span>Cost</span>{mine ? <Chips label="Cost" options={Object.entries(COST).map(([n, t]) => [Number(n), t])} on={costOf(meal)} pick={cost => run(() => food.saveMeal({ cost }, meal.id))} /> : COST[costOf(meal)] || 'Not known'}</div>
        <Nutrition meal={meal} />
        {note}
        {row && <section className="fd-row">
          {cook && <p><span>Eating</span><span className="fd-step"><button type="button" aria-label="One fewer" disabled={busy || row.people < 2} onClick={() => run(() => onRow(row, { people: row.people - 1 }))}><Minus size={16} /></button><b>{row.people}</b><button type="button" aria-label="One more" disabled={busy || row.people > 11} onClick={() => run(() => onRow(row, { people: row.people + 1 }))}><Plus size={16} /></button></span></p>}
          {cook && later.length > 0 && <p className="wk-quiet">Also covers {later.map(r => format(parseISO(r.day), 'EEEE')).join(' and ')}.</p>}
          {spots.length > 0 && <p className="fd-also"><button type="button" className="wk-link" disabled={busy} onClick={() => run(() => onMore(planDish({ meal, days: spots, slot: row.slot, userId: row.user_id, people: row.people, cooks })))}>Have it on {spots.length === 1 ? format(parseISO(spots[0]), 'EEEE') : `the other ${spots.length} days`} too</button></p>}
          <div><button type="button" className="btn btn-career" onClick={onSwap}>Swap it</button><button type="button" className="wk-link" disabled={busy} onClick={() => run(async () => { await onRemove(row); onClose() })}>Take it out{later.length ? ', with its leftovers' : ''}</button></div>
        </section>}
        {row && <><h3>Switch it up</h3><p className="wk-quiet">What’s different on {format(parseISO(row.day), 'EEEE')}? It goes on your shopping list too.</p><Switch slot={row.slot} meal={meal} extras={extras} busy={busy} onChange={x => run(() => onRow(row, { extras: x }))} /></>}
        {(meal.ingredients || []).length > 0 ? <><h3>Ingredients</h3><ul>{meal.ingredients.map((x, i) => <li key={i}>{x}</li>)}</ul></> : <p className="wk-quiet">No ingredients yet, so it won’t add anything to your shopping list.</p>}
        {!row && (meal.extras || []).length > 0 && <><h3>Sometimes</h3><ul>{meal.extras.map(x => <li key={x}>{x}</li>)}</ul></>}
        {(meal.steps || []).length > 0 && <><h3>Steps</h3><ol>{meal.steps.map((x, i) => <li key={i}>{x}</li>)}</ol></>}
        <footer>
          {mine ? <button type="button" className="btn fd-more" onClick={onEdit}>Edit</button> : <button type="button" className="btn fd-more" disabled={busy} onClick={() => run(onCopy)}>Save my own copy</button>}
          {taste.never ? <button type="button" className="wk-link" disabled={busy} onClick={() => run(() => food.taste(meal.id, { never: false }))}>Suggest it again</button> : <button type="button" className="wk-link" disabled={busy} onClick={() => run(() => food.taste(meal.id, { never: true }))}>Don’t suggest it</button>}
          {mine && (sure ? <button type="button" className="wk-link mo-danger" disabled={busy} onClick={() => run(async () => { await food.removeMeal(meal.id); onClose() })}>Yes, delete it for good</button> : <button type="button" className="wk-link" onClick={() => setSure(true)}>Delete</button>)}
        </footer>
      </div>
    </Side>
  )
}
