import { useRef, useState } from 'react'
import { cardSays, colourOf, groups, shortName, stageOf, stages, upNext, weeksBack } from '../../lib/content'
import { useSave } from '../../hooks/useSave'

const SHOW = 4

// What's nearest to being posted, then everything by how far along it is.
export default function Board({ d, person, now, today, onOpen, onMove, onStep, onBatches, children }) {
  const next = upNext(d.ideas, person, today), [skip, setSkip] = useState(0), up = next.length ? next[skip % next.length] : null, { busy, note, run } = useSave()
  const [all, setAll] = useState({}), held = useRef(null), [over, setOver] = useState(null), cols = stages(person), sets = groups(d.ideas, d.batches), weeks = weeksBack(d.ideas, now), top = Math.max(...weeks.map(w => w.n), 1)
  const press = () => (up.open ? onOpen(up.i, up.open) : run(async () => { await (up.to ? onMove(up.i, up.to) : onStep(up.i, up.patch, up.done)); setSkip(0) }))
  const inCol = id => { const l = d.ideas.filter(i => stageOf(i, person) === id); return id === 'posted' ? l.sort((a, b) => (b.posted_date || '').localeCompare(a.posted_date || '')) : l.sort((a, b) => (a.post_on || a.film_on || '9').localeCompare(b.post_on || b.film_on || '9') || (b.created_at || '').localeCompare(a.created_at || '') || (a.part || 0) - (b.part || 0)) }
  return (
    <>
      {up && <section className="co-next"><div><small>Up next</small><h2>{up.i.title}</h2><p>{up.says}</p></div><div>{next.length > 1 && <button type="button" className="wk-link" onClick={() => setSkip(n => n + 1)}>Pick another</button>}<button type="button" className="btn btn-career" disabled={busy} onClick={press}>{up.button}</button></div></section>}
      {note}
      {children}
      <div className="co-board" style={{ '--n': cols.length }}>
        {cols.map(([id, name]) => { const list = inCol(id), shown = all[id] ? list : list.slice(0, SHOW); return (
          <section key={id} className={`${over === id ? 'over' : ''}${list.length ? '' : ' none'}`} onDragOver={e => { if (held.current) { e.preventDefault(); if (over !== id) setOver(id) } }} onDrop={e => { e.preventDefault(); const i = held.current; held.current = null; setOver(null); if (i && stageOf(i, person) !== id) run(() => onMove(i, id)) }}>
            <h3>{name}<span>{list.length}</span></h3>
            {shown.map(i => { const says = cardSays(i, id, today); return (
              <button type="button" key={i.id} className="co-card" draggable onDragStart={e => { held.current = i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', '') }} onDragEnd={() => { held.current = null; setOver(null) }} onClick={() => onOpen(i)}>
                {i.pillar && <em style={{ background: colourOf(d.topics, i.pillar) }}>{i.pillar}</em>}<b>{i.title}</b>{says && <small>{says}</small>}{id === 'with' && i.needs && <small className="need">Needs {i.needs}</small>}
              </button>) })}
            {list.length > SHOW && <button type="button" className="wk-link" onClick={() => setAll(x => ({ ...x, [id]: !x[id] }))}>{all[id] ? 'Show fewer' : `${list.length - SHOW} more`}</button>}
          </section>) })}
      </div>
      <div className="co-low">
        {sets.map(g => <section className="co-box" key={g.kind + g.name}><h2>{g.name}</h2><p>{g.kind}, {g.done} of {g.all.length} posted</p><div className="co-parts">{g.all.map((i, k) => <button type="button" key={i.id} className={stageOf(i) === 'posted' ? 'on' : ''} onClick={() => onOpen(i)}><small>{g.film ? stages(person).find(([id]) => id === stageOf(i, person))[1] : `Part ${i.part || k + 1}`}</small><span>{shortName(i)}</span></button>)}</div>{g.film && <button type="button" className="wk-link" onClick={onBatches}>{g.film.some(x => x >= today) ? 'See the filming plan' : 'Plan the filming'}</button>}</section>)}
        <section className="co-box"><h2>Showing up</h2><p>What you’ve posted each week</p><div className="co-weeks">{weeks.map(w => <span key={w.says} className={w.n ? 'on' : ''}>{w.n}<i style={{ height: w.n ? Math.max(14, (w.n / top) * 62) : 4 }} />{w.says}</span>)}</div></section>
      </div>
    </>
  )
}
