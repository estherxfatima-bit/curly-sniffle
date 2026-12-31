import { useState } from 'react'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { anyOf } from '../../lib/books'
import { Chips } from '../food/bits'
import { Cover, Tags } from './bits'

const PLACES = ['Next', 'Then', 'After that'], SHORT = 'Under 250 pages', FEW = 8

// The order you'd like to read them in.
export function Plan({ list, busy, onMove, onOff, onStart, onOpen }) {
  return (
    <section className="bk-plan"><header className="bk-bar"><h2>Your reading plan</h2></header>
      {list.length ? <ol>{list.map((b, i) => (
        <li key={b.id}><p>{PLACES[i] || `Number ${i + 1}`}</p>
          <button type="button" className="bk-planned" onClick={() => onOpen(b)}><Cover book={b} /><span><b>{b.title}</b><small>{b.author}</small><Tags book={b} /></span></button>
          <div><button type="button" className="wk-link" disabled={busy} aria-label={`Start ${b.title}`} onClick={() => onStart(b)}>Start it</button><button type="button" className="wk-link" disabled={busy} aria-label={`Take ${b.title} off the plan`} onClick={() => onOff(b)}>Take off</button>
            {list.length > 1 && <span><button type="button" disabled={busy || !i} aria-label={`Read ${b.title} sooner`} onClick={() => onMove(i, -1)}><ArrowLeft size={18} /></button><button type="button" disabled={busy || i === list.length - 1} aria-label={`Read ${b.title} later`} onClick={() => onMove(i, 1)}><ArrowRight size={18} /></button></span>}</div>
        </li>))}</ol>
        : <p className="bk-line">Nothing lined up yet. Press <b>Read next</b> on a book below and it goes here.</p>}
    </section>
  )
}

// Everything you could read, with enough about each one to choose.
export function Could({ list, busy, onPlan, onStart, onOpen, onAdd, onSuggest }) {
  const [on, setOn] = useState([]), [all, setAll] = useState(false), [pick, setPick] = useState(null)
  const counts = {}; for (const b of list) for (const g of b.genres || []) counts[g] = (counts[g] || 0) + 1
  const short = list.filter(b => b.pages && b.pages < 250).length, names = Object.keys(counts).sort((a, b) => (b === 'Fiction' || b === 'Non-fiction') - (a === 'Fiction' || a === 'Non-fiction') || counts[b] - counts[a] || a.localeCompare(b))
  const options = [...names, ...(short ? [SHORT] : [])].filter(g => { const n = g === SHORT ? short : counts[g]; return (n > 1 && n < list.length) || /iction$/.test(g) && n < list.length || on.includes(g) }), active = on.filter(g => options.includes(g))
  const found = list.filter(b => active.every(g => (g === SHORT ? b.pages && b.pages < 250 : b.genres?.includes(g)))), chosen = found.find(b => b.id === pick), shown = chosen ? [chosen, ...found.filter(b => b !== chosen)] : found
  const choose = () => { const rest = found.filter(b => b.id !== pick); setPick(anyOf(rest.length ? rest : found).id) }
  return (
    <section><header className="bk-bar"><h2>Could read next <i>{list.length || ''}</i></h2><span>{found.length > 1 && <button type="button" className="btn fd-more" onClick={choose}>{chosen ? 'Pick another' : 'Pick one for me'}</button>}<button type="button" className="btn fd-more" onClick={onSuggest}>Suggest something</button><button type="button" className="btn btn-career" onClick={onAdd}>Add a book</button></span></header>
      {list.length > 2 && options.length > 1 && <div className="bk-filter"><Chips label="Show only" options={options.map(g => [g, g])} on={active} pick={g => { setPick(null); setOn(active.includes(g) ? active.filter(x => x !== g) : [...active, g]) }} />{active.length > 0 && <button type="button" className="wk-link" onClick={() => setOn([])}>Show all</button>}</div>}
      {!list.length && <p className="bk-line">Nothing waiting. Add one the next time somebody recommends something.</p>}
      {list.length > 0 && !found.length && <p className="bk-line">Nothing on your shelf is all of those. <button type="button" className="wk-link" onClick={() => setOn([])}>Show all</button></p>}
      <div className="bk-could">{(all ? shown : shown.slice(0, FEW)).map(b => (
        <article key={b.id} className={b === chosen ? 'picked' : ''}>
          <button type="button" className="bk-shut" aria-label={`Open ${b.title}`} onClick={() => onOpen(b)}><Cover book={b} /></button>
          <div>{b === chosen && <p className="bk-how" role="status">How about this one?</p>}
            <button type="button" className="bk-name" onClick={() => onOpen(b)}>{b.title}</button><small>{b.author}</small><Tags book={b} />
            {b.about && <p className="bk-about-line">{b.about}</p>}
            <p className="bk-do"><button type="button" className="btn fd-more" disabled={busy} aria-label={`Read ${b.title} next`} onClick={() => onPlan(b)}>Read next</button><button type="button" className="wk-link" disabled={busy} aria-label={`Start ${b.title}`} onClick={() => onStart(b)}>{b.status === 'paused' ? 'Carry on' : 'Start it now'}</button></p></div>
        </article>))}</div>
      {shown.length > FEW && <button type="button" className="wk-link bk-all" onClick={() => setAll(x => !x)}>{all ? 'Show fewer' : `Show all ${shown.length}`}</button>}
    </section>
  )
}
