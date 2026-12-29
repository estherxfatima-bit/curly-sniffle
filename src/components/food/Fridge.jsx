import { useState } from 'react'
import { cap } from '../../lib/food'
import { pantry, stapleOf } from '../../lib/foodMatch'
import { useSave } from '../../hooks/useSave'

const FEW = 12

// Tick what's in. It's kept, and shared with whoever shares your shopping list.
export default function Fridge({ meals, fridge, setFridge, shared, onDone }) {
  const { note, run, busy } = useSave(), [text, setText] = useState(''), [more, setMore] = useState([]), aisles = pantry(meals, fridge)
  const flip = x => run(() => setFridge(fridge.includes(x) ? { out: [x] } : { in: [x] }))
  const add = e => { e.preventDefault(); const list = text.split(/,|\n/).map(s => s.trim()).filter(Boolean).map(s => stapleOf(s).slice(0, 60)); if (list.length) run(async () => { await setFridge({ in: [...new Set(list)] }); setText('') }) }
  return (
    <div className="fd-fridge">
      <p className="wk-quiet">Tick what’s in. Oils, sauces and spices are taken as in already.{shared ? ` ${shared} can see and change this too.` : ''}</p>
      <form onSubmit={add}><input aria-label="Add something you have" placeholder="Add more, like peas, halloumi" maxLength={200} value={text} onChange={e => setText(e.target.value)} />{text.trim() && <button className="btn fd-more" disabled={busy}>Add</button>}</form>
      {note}
      {aisles.map(([aisle, list]) => { const all = more.includes(aisle), shown = all ? list : list.filter((x, i) => i < FEW || fridge.includes(x)); return (
        <section key={aisle}><h3>{aisle}</h3><div className="fd-chips" role="group" aria-label={aisle}>{shown.map(x => <button type="button" key={x} aria-pressed={fridge.includes(x)} onClick={() => flip(x)}>{cap(x)}</button>)}{shown.length < list.length && <button type="button" className="fd-rest" onClick={() => setMore(m => [...m, aisle])}>{list.length - shown.length} more</button>}</div></section>) })}
      <footer><button type="button" className="btn btn-career" disabled={!fridge.length} onClick={onDone}>{fridge.length ? 'See what I can make' : 'Tick something first'}</button>{fridge.length > 0 && <button type="button" className="wk-link" disabled={busy} onClick={() => run(() => setFridge({ out: fridge }))}>Untick everything</button>}</footer>
    </div>
  )
}
