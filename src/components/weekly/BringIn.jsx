import { useState } from 'react'
import { Check, Plus } from 'lucide-react'
import Answer from './Answer'

const SHOW = 3

// Things from around Life OS that could go into this week, by where they're from.
export default function BringIn({ sources, name, where = 'this week', cats, start, onAdd, onUndo, onAnswer, onDump, onClose }) {
  const [only, setOnly] = useState(start || null)
  const [added, setAdded] = useState({}) // id → the task it became
  const [asking, setAsking] = useState(null)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')
  const [text, setText] = useState('')
  const [area, setArea] = useState('Personal')
  const [gone, setGone] = useState([]) // deleted from Saved for later
  const lines = text.split('\n').map(l => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim()).filter(Boolean)
  const filled = (sources || []).map(s => (gone.length ? { ...s, items: s.items.filter(i => !gone.includes(i.id)) } : s)).filter(s => s.items.length), shown = filled.filter(s => !only || s.id === only)

  async function go(id, work) {
    setBusy(id); setError('')
    try { await work() } catch (e) { setError(`That didn't work: ${e.message}`) }
    setBusy(null)
  }
  const add = (item, from) => go(item.id, async () => { const row = await onAdd(item, from); setAdded(a => ({ ...a, [item.id]: row })) })
  const undo = item => go(item.id, async () => { await onUndo(item, added[item.id]); setAdded(a => ({ ...a, [item.id]: null })) })
  const dump = later => go('dump', async () => { await onDump(lines, later ? null : area); setText('') })

  return (
    <section className="wk-bring card" aria-label="Bring in">
      <header><h2>Bring in</h2><button type="button" className="wk-link" onClick={onClose}>Back to {name}</button></header>
      <div className="wk-dump">
        <textarea rows={Math.max(2, Math.min(8, text.split('\n').length))} aria-label="Dump anything here, one on each line" placeholder={'Dump anything here,\none on each line'} value={text} onChange={e => setText(e.target.value)} />
        {lines.length > 0 && <div>
          <label className="wk-pick on"><span className="wk-sr">Category</span><select value={area} onChange={e => setArea(e.target.value)}>{cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <button type="button" className="btn btn-career" disabled={busy === 'dump'} onClick={() => dump(false)}>{lines.length === 1 ? 'Add it' : `Add all ${lines.length}`}</button>
          <button type="button" className="wk-link" disabled={busy === 'dump'} onClick={() => dump(true)}>Keep for later</button>
        </div>}
      </div>
      {error && <p className="wk-error" role="alert">{error}</p>}
      {!sources ? <p className="wk-quiet">Looking…</p> : <>
        {filled.length > 1 && <div className="wk-tabs" role="group" aria-label="Where from">
          <button type="button" aria-pressed={!only} onClick={() => setOnly(null)}>Everything</button>
          {filled.map(s => <button type="button" key={s.id} aria-pressed={only === s.id} onClick={() => setOnly(s.id)}>{s.short} {s.items.length}</button>)}
        </div>}
        {!shown.length && <p className="wk-quiet">{only ? 'Nothing here to bring in. ' : 'Nothing waiting anywhere else. '}{only === 'goals' && 'Add steps to a goal’s milestones and they’ll show here.'}</p>}
        <div className={`wk-from ${shown.length === 1 ? 'one' : ''}`}>{shown.map(s => {
          const list = only ? s.items : s.items.slice(0, SHOW)
          return (
            <section key={s.id}>
              <h3>{s.title}</h3>
              {list.map(i => {
                const mine = added[i.id], there = !mine && i.row
                return (
                  <div key={i.id} className="wk-item">
                    <p><b>{i.title}</b><small>{i.sub}{i.remove && !mine && !there && <> <button type="button" className="wk-link" disabled={busy === i.id} aria-label={`Delete: ${i.title}`} onClick={() => go(i.id, async () => { await i.remove(); setGone([...gone, i.id]) })}>Delete</button></>}</small></p>
                    {there ? <span className="wk-in" title={`Already in ${where}`}><Check size={16} aria-label={`Already in ${where}`} /></span>
                      : <button type="button" className={mine ? 'in' : ''} disabled={busy === i.id || (mine && !i.undo)} aria-label={mine ? `Take out: ${i.title}` : `Bring in: ${i.title}`} onClick={() => (mine ? undo(i) : i.ask ? setAsking(asking === i.id ? null : i.id) : add(i))}>{mine ? <Check size={16} /> : <Plus size={18} />}</button>}
                    {asking === i.id && !mine && <Answer task={i.from} start="not_done" only={['partly', 'not_done']} save="Save and bring in" onCancel={() => setAsking(null)} onSave={async a => { const from = await onAnswer(i.from, a); await add(i, from); setAsking(null) }} />}
                  </div>
                )
              })}
              {!only && s.items.length > SHOW && <button type="button" className="wk-link" onClick={() => setOnly(s.id)}>{s.items.length - SHOW} more</button>}
            </section>
          )
        })}</div>
        {sources.some(s => s.failed) && <p className="wk-error" role="alert">Couldn’t load {sources.filter(s => s.failed).map(s => s.title.toLowerCase()).join(' or ')}.</p>}
      </>}
    </section>
  )
}
