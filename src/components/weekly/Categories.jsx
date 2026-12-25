import { useState } from 'react'
import { createPortal } from 'react-dom'
import useLockBodyScroll from '../../hooks/useLockBodyScroll'
import { colourVars, isBuiltIn } from '../../lib/weekly'

// Each person's own names and colours, and any categories they add.
// rename: false when the name is what's saved on each task.
export default function Categories({ cats, used, rename = true, onSave, onClose }) {
  useLockBodyScroll()
  const [list, setList] = useState(cats)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (id, patch) => setList(list.map(c => (c.id === id ? { ...c, ...patch } : c)))
  const fresh = name.trim(), taken = list.some(c => c.name.trim().toLowerCase() === fresh.toLowerCase() || c.id.toLowerCase() === fresh.toLowerCase())
  const add = () => { if (fresh && !taken) { setList([...list, { id: fresh, name: fresh, colour: '#0f6c86' }]); setName('') } }
  async function save(e) {
    e.preventDefault()
    setBusy(true); setError('')
    try { await onSave(list.map(({ id, name: n, colour }) => ({ id, colour, name: n.trim() || id }))) } catch (err) { setError(err.message); setBusy(false) }
  }
  return createPortal(
    <div className="modal-overlay" onClick={onClose}><form className="modal wk-cats" role="dialog" aria-label="Categories and colours" onClick={e => e.stopPropagation()} onSubmit={save}>
      <h2>Categories and colours</h2>
      <p>These are yours. Changing them doesn’t change anyone else’s.</p>
      {list.map(c => <div key={c.id} className={rename ? '' : 'plain'}>
        <input type="color" aria-label={`Colour for ${c.name}`} value={c.colour} onChange={e => set(c.id, { colour: e.target.value })} />
        {rename && <input aria-label={`Name for ${c.id}`} maxLength={30} value={c.name} onChange={e => set(c.id, { name: e.target.value })} />}
        <span className="wk-pill colour" style={colourVars(c.colour)}>{c.name || c.id}</span>
        {(!rename || !isBuiltIn(c.id)) && !used.includes(c.id) && <button type="button" className="wk-link" aria-label={`Remove ${c.name}`} onClick={() => setList(list.filter(x => x.id !== c.id))}>Remove</button>}
      </div>)}
      <div><input className="wk-new" aria-label="New category" placeholder="Add a category" maxLength={30} value={name} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add() } }} /><button type="button" className="wk-link" disabled={!fresh || taken} onClick={add}>Add</button></div>
      {error && <p className="wk-error" role="alert">{error}</p>}
      <footer><button className="btn btn-career" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button><button type="button" className="wk-link" onClick={onClose}>Cancel</button></footer>
    </form></div>, document.body)
}
