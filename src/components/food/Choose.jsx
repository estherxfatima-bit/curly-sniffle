import { useMemo, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { ENERGY, candidates, leftoversFor, planDish, spread } from '../../lib/food'
import { useEnergy } from '../../hooks/useEnergy'
import { useSave } from '../../hooks/useSave'
import { Side } from '../money/bits'
import { Chips, Effort, Facts, Pic, Switch } from './bits'
import Look from './Look'

// Picking one meal: three that suit, three more, anything by name, or nothing at all.
export default function Choose({ spot, rows, days, data, counts, people, today, cooks, nextMonday, taste, onPick, onRemove, onRow, onClose }) {
  const { day, slot, row } = spot, { meals, tastes } = data, { busy, note, run } = useSave()
  const { chosen } = useEnergy(), [energy, setEnergy] = useState(day === today && chosen || 'normal'), [on, setOn] = useState([spot.day]), [seen, setSeen] = useState(0), [text, setText] = useState(''), [useRest, setUseRest] = useState(true), [look, setLook] = useState(null)
  // The order is shuffled once for each energy, so it doesn't jump about while you look.
  const [mix] = useState(() => Object.fromEntries(meals.map(m => [m.id, Math.random()])))
  const { list, stretched } = useMemo(() => {
    const ids = meals.map(m => m.id); let i = 0
    return candidates({ slot, energy, meals: meals.filter(m => m.id !== row?.meal_id), tastes, counts, day, mix: () => mix[ids[i++ % ids.length]] || .5 })
  }, [meals, tastes, slot, energy, day, counts, mix, row])
  const at = seen < list.length ? seen : 0, three = list.slice(at, at + 3) // round again only once you've seen them all
  const q = text.trim().toLowerCase(), hits = q ? meals.filter(m => m.name.toLowerCase().includes(q)).slice(0, 6) : [], rest = leftoversFor(day, slot, rows, meals)
  const base = { user_id: data.home, day, slot, people: row?.people || people, extras: [] }
  // Other days with nothing in them can have the same thing.
  const spots = days.filter(d => d === day || (d >= today && !rows.some(r => r.day === d && r.slot === slot))), many = on.length > 1
  const pick = add => run(async () => { await onPick(add); onClose() })
  const choose = meal => {
    if (many) { const all = planDish({ meal, days: on, slot, userId: data.home, people: base.people, cooks: useRest ? (cooks === 'bulk' ? 'bulk' : 'few') : 'fresh' }); pick([...all.filter(r => r.day === day), ...all.filter(r => r.day !== day)]); return }
    const r = { ...base, kind: 'meal', meal_id: meal.id, title: meal.name }, others = rows.filter(x => x !== row)
    pick([r, ...(useRest ? spread(r, meal, days, (d, s) => others.some(x => x.day === d && x.slot === s)) : [])])
  }
  const own = title => pick([day, ...on.filter(d => d !== day)].map(d => ({ ...base, day: d, kind: 'own', title })))
  const card = m => (
    <article key={m.id} className="fd-choice">
      <button type="button" disabled={busy} onClick={() => choose(m)}><Pic meal={m} size={34} /><b>{m.name}</b><Facts meal={m} more={m.serves > 1 ? `makes ${m.serves}` : ''} /><Effort level={m.effort} /></button>
      <p><button type="button" className="wk-link" onClick={() => setLook(m)}>{m.source_url ? 'Watch or read it' : 'See the recipe'}</button><button type="button" className="wk-link" disabled={busy} onClick={() => run(() => taste(m.id, { skip_until: nextMonday }))}>Not this week</button><button type="button" className="wk-link" disabled={busy} onClick={() => run(() => taste(m.id, { never: true }))}>Don’t suggest again</button></p>
    </article>
  )
  if (look) return <Side title={look.name} onClose={onClose}><Look meal={look} onBack={() => setLook(null)}>{note}<button type="button" className="btn btn-career" disabled={busy} onClick={() => choose(look)}>Have this</button></Look></Side>
  return (
    <Side title={`${format(parseISO(day), 'EEEE')} ${slot}`} onClose={onClose}>
      <div className="fd-choose">
        {row && <p className="fd-is"><span>Now: {row.kind === 'leftovers' ? 'leftover ' : ''}{row.title}</span><button type="button" className="wk-link" disabled={busy} onClick={() => run(async () => { await onRemove(row); onClose() })}>Take it out</button></p>}
        {row && !row.meal_id && row.kind === 'own' && <><h3>Switch it up</h3><Switch slot={slot} extras={row.extras || []} busy={busy} onChange={extras => run(() => onRow(row, { extras }))} /></>}
        {spots.length > 1 && <><h3>Which days?</h3><div className="fd-days"><Chips label="Days" options={spots.map(d => [d, format(parseISO(d), 'EEE')])} on={on} pick={d => d !== day && setOn(on.includes(d) ? on.filter(x => x !== d) : [...on, d])} />{spots.length > 2 && <button type="button" className="wk-link" onClick={() => setOn(on.length === spots.length ? [day] : spots)}>{on.length === spots.length ? 'Just this day' : 'All week'}</button>}</div></>}
        <h3>How’s your energy?</h3>
        <Chips label="Energy" options={ENERGY.map(e => [e.id, e.name])} on={energy} pick={id => { setEnergy(id); setSeen(0) }} />
        {note}
        {three.length > 0 && <>
          {stretched && <p className="wk-quiet">You don’t have many {energy === 'low' ? 'easy ones' : 'like that'} for {slot}, so a few others are in here too.</p>}
          <div className="fd-three">{three.map(card)}</div>
          <div className="fd-under">{list.length > 3 && <button type="button" className="btn fd-more" onClick={() => setSeen(at + 3 < list.length ? at + 3 : 0)}>{at + 3 < list.length ? `Show me ${list.length - at - 3 < 3 ? 'the rest' : 'three more'}` : 'Back to the first ones'}</button>}<label className="mo-check"><input type="checkbox" checked={useRest} onChange={e => setUseRest(e.target.checked)} />{many ? (cooks === 'bulk' ? 'Cook it all in one go' : 'Make it in batches') : 'Put leftovers on the next days'}</label></div>
        </>}
        {!three.length && <p className="wk-quiet">No {slot} recipes to suggest yet. Search below, or add one in Recipes.</p>}
        {rest.length > 0 && <><h3>Finish something off</h3><div className="fd-list">{rest.map(({ meal, cooked }) => <button type="button" key={cooked} disabled={busy} onClick={() => pick([{ ...base, kind: 'leftovers', meal_id: meal.id, title: meal.name, cooked }])}><Pic meal={meal} size={18} /><span>Leftover {meal.name}</span></button>)}</div></>}
        <h3>Something else</h3>
        <form onSubmit={e => { e.preventDefault(); if (hits[0]?.name.toLowerCase() === q) choose(hits[0]); else if (q) own(text.trim()) }}><input aria-label="Search or type a meal" placeholder="Search, or type anything: toast, takeaway" maxLength={120} value={text} onChange={e => setText(e.target.value)} /></form>
        <div className="fd-list">
          {hits.map(m => <button type="button" key={m.id} disabled={busy} onClick={() => choose(m)}><Pic meal={m} size={18} /><span>{m.name}</span><Effort level={m.effort} /></button>)}
          {q && <button type="button" disabled={busy} onClick={() => own(text.trim())}><span>Just write “{text.trim()}”</span></button>}
          {!q && <button type="button" disabled={busy} onClick={() => pick([{ ...base, kind: 'out', title: 'Eating out' }])}><span>Eating out</span></button>}
        </div>
      </div>
    </Side>
  )
}
