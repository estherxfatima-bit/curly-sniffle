import { useState } from 'react'
import { Check, X } from 'lucide-react'
import { shoppingList } from '../../lib/food'
import { shopCost } from '../../lib/foodCost'
import { useSave } from '../../hooks/useSave'
import { Form } from '../money/bits'
import { Rough } from './bits'

export default function Shop({ rows, data, food, budget, setBudget }) {
  const [asking, setAsking] = useState(false)
  const { note, run, busy } = useSave(), [text, setText] = useState(''), aisles = shoppingList(rows, data.meals, data.marks, data.earlier, data.fridge)
  const all = aisles.flatMap(a => a.items), need = all.filter(i => !i.have), got = need.filter(i => i.done).length, have = all.filter(i => i.have), bare = rows.filter(r => r.kind === 'own' || (r.kind === 'meal' && !data.meals.find(m => m.id === r.meal_id)?.ingredients?.length))
  const mark = (i, patch) => run(() => food.mark(data.shopHome, i.key, { done: i.done, have: i.have, ...patch }, i.mine ? i.name : undefined))
  const add = e => { e.preventDefault(); const label = text.trim(); if (label) run(async () => { await food.mark(data.shopHome, `own:${label.toLowerCase()}`, { done: false }, label); setText('') }) }
  return (
    <div className="fd-shop">
      <form onSubmit={add}><input aria-label="Add something to the list" placeholder="Add anything else" maxLength={120} value={text} onChange={e => setText(e.target.value)} /><button className="btn btn-career" disabled={busy || !text.trim()}>Add</button></form>
      {note}
      {!all.length && <p className="wk-empty">Your list makes itself once there are meals in the week.</p>}
      {need.length > 0 && <p className="fd-got" role="status">{got === need.length ? 'That’s everything.' : got ? `${got} of ${need.length} in the basket` : `${need.length} thing${need.length === 1 ? '' : 's'} to get`}</p>}
      {need.length > 0 && (asking ? <Form fields={[{ key: 'budget', label: 'What you’d like to spend on a week’s shop', type: 'money', need: true }]} start={{ budget: budget ? String(budget) : '' }} onSave={r => setBudget(r.budget)} onClose={() => setAsking(false)} /> : <p className="fd-cost"><Rough cost={shopCost(aisles)} budget={budget} />. <button type="button" className="wk-link" onClick={() => setAsking(true)}>{budget ? 'Change' : 'Set a weekly amount'}</button><small>A guess from typical prices. Oils, sauces, spices and anything already in aren’t counted.</small></p>)}
      <div className="fd-aisles">{aisles.filter(a => a.items.some(i => !i.have)).map(a => <section key={a.aisle}><h2>{a.aisle}</h2>{a.items.filter(i => !i.have).map(i => (
        <div key={i.key} className={`fd-item ${i.done ? 'done' : ''}`}>
          <button type="button" aria-pressed={i.done} onClick={() => mark(i, { done: !i.done })}><i>{i.done && <Check size={15} strokeWidth={3} />}</i><span>{i.name}<small>{i.meals.join(', ')}</small></span><b>{i.amount}</b></button>
          {i.mine ? <button type="button" className="fd-x" aria-label={`Remove ${i.name}`} onClick={() => run(() => food.unmark(i.id))}><X size={16} /></button> : <button type="button" className="wk-link" onClick={() => mark(i, { have: true })}>Got it in</button>}
        </div>))}</section>)}</div>
      {have.length > 0 && <section className="fd-have"><h2>Already in</h2><p>{have.map(i => <button type="button" key={i.key} title="Put it back on the list" onClick={() => mark(i, { have: false })}>{i.name}<X size={13} aria-label="put back on the list" /></button>)}</p></section>}
      {bare.length > 0 && <p className="wk-quiet">Nothing’s been added for {[...new Set(bare.map(r => r.title))].join(', ')}, because there are no ingredients to go on. Add {new Set(bare.map(r => r.title)).size === 1 ? 'it' : 'them'} in Recipes, or type what you need at the top.</p>}
    </div>
  )
}
