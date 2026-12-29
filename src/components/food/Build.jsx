import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { Check, Play, X } from 'lucide-react'
import { COOKS, EFFORT, SLOTS, candidates, cap, cookDay, optionsFor, planDish, shareDays, shoppingList, tiktokId, tooLate } from '../../lib/food'
import { useSave } from '../../hooks/useSave'
import { Side } from '../money/bits'
import { shopCost } from '../../lib/foodCost'
import { GOOD_FOR, byFridge, covers, fits } from '../../lib/foodMatch'
import { Chips, Effort, Facts, Pic, Rough, Switch } from './bits'
import Fridge from './Fridge'
import Look from './Look'

const short = d => format(parseISO(d), 'EEE'), long = d => format(parseISO(d), 'EEEE')
const HOW_MANY = { breakfast: 1, lunch: 1, dinner: 2 } // what "Choose for me" ticks

const NONE = { breakfast: [], lunch: [], dinner: [], snack: [] }

// First pick what you fancy, then say when. Nothing goes in the week until you save it.
export default function Build({ days, today, rows, data, counts, people, habit, setHabit, saved, cleared, setFridge, shared, onClear, onUnclear, note: problem, onSave, onClose }) {
  const { meals, tastes } = data, { busy, note, run } = useSave()
  const [step, setStep] = useState('pick'), [slot, setSlot] = useState('breakfast'), [effort, setEffort] = useState(0), [text, setText] = useState(''), [good, setGood] = useState([]), [using, setUsing] = useState(false), [look, setLook] = useState(null), fridge = data.fridge
  const [picks, setPicks] = useState(NONE) // recipe ids, or { own: 'Mince' }
  const [when, setWhen] = useState({}), [fresh, setFresh] = useState([]), [extras, setExtras] = useState({}), [open, setOpen] = useState(null)
  const free = s => days.filter(d => d >= today && !rows.some(r => r.day === d && r.slot === s)), mealOf = id => meals.find(m => m.id === id), nameOf = id => mealOf(id)?.name || id
  const share = next => setWhen(Object.fromEntries(SLOTS.map(s => [s, shareDays(next[s], free(s))])))
  const change = next => { setPicks(next); share(next) }, flip = id => change({ ...picks, [slot]: picks[slot].includes(id) ? picks[slot].filter(x => x !== id) : [...picks[slot], id] })
  const restart = () => { setPicks(NONE); setWhen({}); setFresh([]); setExtras({}); setOpen(null); setText(''); setStep('pick') }
  const own = () => { const t = text.trim(); if (!t) return; const known = meals.find(m => m.name.toLowerCase() === t.toLowerCase())?.id || t; if (!picks[slot].includes(known)) flip(known); setText('') }
  const choose = () => {
    const energy = { 0: 'normal', 1: 'low', 2: 'normal', 3: 'up' }[effort], next = { ...picks }
    for (const [s, n] of Object.entries(HOW_MANY)) if (free(s).length) { const others = Object.entries(next).filter(([k]) => k !== s).flatMap(([, l]) => l); const all = candidates({ slot: s, energy, meals: meals.filter(m => !others.includes(m.id) && fits(m, good)), tastes, counts, day: today }).list; next[s] = (using ? [...new Set([...byFridge(all, fridge), ...all])] : all).slice(0, n).map(m => m.id) }
    change(next); setStep('when')
  }
  const all = SLOTS.flatMap(s => picks[s]).length, suits = optionsFor({ slot, effort, meals, tastes, counts, day: today }).filter(m => fits(m, good)), list = using ? byFridge(suits, fridge) : suits, typed = picks[slot].filter(id => !mealOf(id)), used = SLOTS.filter(s => picks[s].length)
  // A day belongs to one dish, so giving it to one takes it from the other.
  const give = (s, id, d) => setWhen(w => ({ ...w, [s]: Object.fromEntries(Object.entries(w[s]).map(([k, l]) => [k, k === id ? (l.includes(d) ? l.filter(x => x !== d) : [...l, d].sort()) : l.filter(x => x !== d)])) }))
  const { cooks = 'few', on: cookOn = 0 } = habit, how = (s, id) => (fresh.includes(`${s}/${id}`) ? 'fresh' : cooks)
  const rowsFor = () => used.flatMap(s => picks[s].flatMap(id => planDish({ meal: mealOf(id), title: id, days: when[s]?.[id] || [], slot: s, userId: data.home, people, cooks: how(s, id), extras: Object.fromEntries((when[s]?.[id] || []).map(d => [d, extras[`${s}/${d}`] || []])) })))
  const made = step === 'when' ? rowsFor() : []

  if (look) { const on = picks[slot].includes(look.id); return <Side title="Build my week" onClose={onClose}><Look meal={look} onBack={() => setLook(null)}>{step === 'pick' && <button type="button" className="btn btn-career" onClick={() => { flip(look.id); setLook(null) }}>{on ? 'Take it off my list' : `Pick this for ${slot}`}</button>}</Look></Side> }
  if (step === 'fridge') return <Side title="What have you got in?" onClose={onClose}><div className="fd-fill fd-build"><button type="button" className="wk-link" onClick={() => setStep('pick')}>Back to the list</button><Fridge meals={meals} fridge={fridge} setFridge={setFridge} shared={shared} onDone={() => { setUsing(true); setStep('pick') }} /></div></Side>
  if (step === 'pick') return (
    <Side title="Build my week" onClose={onClose}>
      <div className="fd-fill fd-build">
        <p className="wk-quiet">Tick what you fancy. One pick means the same thing all week. Two or more share the days.</p>
        {cleared ? <p className="fd-saved" role="status"><span>Cleared. You’re starting from an empty week.</span><button type="button" className="wk-link" onClick={() => { restart(); onUnclear() }}>Undo</button></p>
          : saved > 0 && <p className="fd-saved"><span>{saved} {saved === 1 ? 'meal is' : 'meals are'} already planned. New picks go in the gaps.</span><button type="button" className="wk-link" onClick={() => { restart(); onClear() }}>Clear and start over</button></p>}
        {problem}
        <p className="fd-use">{using ? <><span>Showing what uses the {fridge.length} {fridge.length === 1 ? 'thing' : 'things'} you’ve got in.</span><button type="button" className="wk-link" onClick={() => setStep('fridge')}>Change</button><button type="button" className="wk-link" onClick={() => setUsing(false)}>Show everything</button></> : <button type="button" className="btn fd-more" onClick={() => setStep('fridge')}>Use what I’ve got in</button>}</p>
        <Chips label="Meal" options={SLOTS.map(s => [s, `${cap(s)}${picks[s].length ? ` (${picks[s].length})` : ''}`])} on={slot} pick={setSlot} />
        {!free(slot).length ? <p className="wk-quiet">{cap(slot)} is already full for the rest of this week.</p> : <>
          <div className="fd-by"><span>Effort</span><Chips label="Effort" options={[[0, 'Any'], ...Object.entries(EFFORT).map(([n, name]) => [Number(n), name])]} on={effort} pick={setEffort} /></div>
          <div className="fd-by"><span>Good for</span><Chips label="Good for" options={GOOD_FOR} on={good} pick={id => setGood(good.includes(id) ? good.filter(x => x !== id) : [...good, id])} /></div>
          <div className="fd-pick">{typed.map(t => <article key={t} className="on"><Pic name={t} size={30} /><button type="button" className="fd-tick" aria-pressed onClick={() => flip(t)}><b>{t}</b><small>Not in your recipes</small></button><i><Check size={15} strokeWidth={3} /></i></article>)}
            {list.map(m => { const on = picks[slot].includes(m.id), c = using && covers(m, fridge); return <article key={m.id} className={on ? 'on' : ''}><button type="button" className="fd-peek" aria-label={`Look at ${m.name}`} onClick={() => setLook(m)}><Pic meal={m} size={30} /><span>{tiktokId(m.source_url) ? <><Play size={11} fill="currentColor" />Watch</> : 'Look'}</span></button><button type="button" className="fd-tick" aria-pressed={on} onClick={() => flip(m.id)}><b>{m.name}</b>{c && <small className="fd-got-in"><b>{c.need.length ? `Got ${c.got.length} of ${c.all}` : 'Got it all in'}</b>{c.need.length > 0 && c.need.length < 5 && `Need ${c.need.join(', ')}`}</small>}<Facts meal={m} /><Effort level={m.effort} /></button>{on && <i><Check size={15} strokeWidth={3} /></i>}</article> })}</div>
          {!list.length && <p className="wk-quiet">{using ? `Nothing for ${slot} uses what you’ve ticked${effort || good.length ? ' with those choices' : ''}.` : `Nothing like that for ${slot}.`} Try other choices, or type something below.</p>}
          <form onSubmit={e => { e.preventDefault(); own() }}><input aria-label="Add something else" placeholder="Something else, like chicken mince" maxLength={120} value={text} onChange={e => setText(e.target.value)} />{text.trim() && <button className="btn fd-more">Add</button>}</form>
        </>}
        <footer><button type="button" className="btn btn-career" disabled={!all} onClick={() => setStep('when')}>{all ? `Choose the days (${all} picked)` : 'Choose the days'}</button><button type="button" className="wk-link" onClick={choose}>Choose for me</button>{all > 0 && <button type="button" className="wk-link" onClick={restart}>Clear my picks</button>}</footer>
      </div>
    </Side>
  )
  return (
    <Side title="Which days?" onClose={onClose}>
      <div className="fd-fill fd-build">
        <button type="button" className="wk-link" onClick={() => setStep('pick')}>Back to the list</button>
        <h3>How do you cook?</h3>
        <Chips label="How you cook" options={COOKS} on={cooks} pick={c => run(() => setHabit({ cooks: c }))} />
        {cooks === 'bulk' && <div className="fd-by"><span>Cook on</span><Chips label="Cook day" options={[[0, 'Sunday'], [1, 'Monday']]} on={cookOn} pick={o => run(() => setHabit({ on: o }))} /></div>}
        {used.map(s => <section key={s}><h3>{cap(s)}</h3>{picks[s].map(id => {
          const on = when[s]?.[id] || [], m = mealOf(id), key = `${s}/${id}`, spots = free(s), late = m && on.length > 1 && how(s, id) === 'bulk' ? tooLate(m, cookDay(days[0], cookOn, today, on[0]), on) : []
          return (
            <article className="fd-when" key={id}>
              <p>{m ? <button type="button" className="fd-peek" aria-label={`Look at ${m.name}`} onClick={() => setLook(m)}><Pic meal={m} size={18} /></button> : <Pic name={nameOf(id)} size={18} />}<b>{nameOf(id)}</b><button type="button" className="fd-x" aria-label={`Take out ${nameOf(id)}`} onClick={() => { const next = { ...picks, [s]: picks[s].filter(x => x !== id) }; change(next); if (!SLOTS.some(x => next[x].length)) setStep('pick') }}><X size={16} /></button></p>
              <div className="fd-chips fd-days" role="group" aria-label={`Days for ${nameOf(id)}`}>{spots.map(d => <button type="button" key={d} aria-label={long(d)} aria-pressed={on.includes(d)} onClick={() => give(s, id, d)}>{short(d)}</button>)}</div>
              {on.length > 1 && <div className="fd-opts">{m && cooks !== 'fresh' && <label className="mo-check"><input type="checkbox" checked={fresh.includes(key)} onChange={() => setFresh(f => (f.includes(key) ? f.filter(x => x !== key) : [...f, key]))} />Make this one fresh each time</label>}<button type="button" className="wk-link" aria-expanded={open === key} onClick={() => setOpen(open === key ? null : key)}>{open === key ? 'Done' : 'Switch it up'}</button></div>}
              {late.length > 0 && <p className="wk-quiet">{late.length === 1 ? `${long(late[0])}’s` : `${long(late[0])} onwards`} is too long for the fridge. Freeze {late.length === 1 ? 'that portion' : 'those portions'}, or make {late.length === 1 ? 'it' : 'them'} fresh.</p>}
              {open === key && on.map(d => <div className="fd-day" key={d}><b>{long(d)}</b><Switch slot={s} meal={m} extras={extras[`${s}/${d}`] || []} onChange={x => setExtras(e => ({ ...e, [`${s}/${d}`]: x }))} /></div>)}
              {open !== key && on.some(d => extras[`${s}/${d}`]?.length) && <p className="wk-quiet">{on.filter(d => extras[`${s}/${d}`]?.length).map(d => `${short(d)}: ${extras[`${s}/${d}`].join(', ')}`).join('. ')}</p>}
            </article>
          )
        })}</section>)}
        {note}
        <footer><button type="button" className="btn btn-career" disabled={busy || !made.length} onClick={() => run(async () => { await onSave(made); onClose() })}>Save my week</button><button type="button" className="wk-link" onClick={choose}>Choose again for me</button><button type="button" className="wk-link" onClick={restart}>Start over</button></footer>
        <p className="wk-quiet">{made.filter(r => r.kind === 'meal').length} to cook{made.some(r => r.kind === 'leftovers') ? `, ${made.filter(r => r.kind === 'leftovers').length} already made by then` : ''}. {made.length > 0 && <><Rough cost={shopCost(shoppingList([...rows, ...made], meals, data.marks, data.earlier, fridge))} budget={habit.budget} />.</>}</p>
      </div>
    </Side>
  )
}
