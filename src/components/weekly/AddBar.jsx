import { useState } from 'react'
import { areaOfGoal } from '../../lib/weekly'
import Fields from './Fields'

const EMPTY = { area: 'Personal', frequency: 'One-off', day_of_week: null, plan_days: null, priority_level: null, goal_id: null }

// One box. The extras only show once you start.
export default function AddBar({ cats, goals, onAdd, onBringIn, name }) {
  const [text, setText] = useState('')
  const [row, setRow] = useState(EMPTY)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const change = patch => setRow(r => {
    const goal = patch.goal_id && goals.find(g => g.id === patch.goal_id), area = goal && areaOfGoal(goal)
    return { ...r, ...patch, ...(area && cats.some(c => c.id === area) ? { area } : {}) }
  })

  async function add(e) {
    e.preventDefault()
    if (!text.trim() || busy) return
    setBusy(true); setError('')
    try {
      const values = { ...row }
      delete values.picking
      await onAdd({ ...values, specific_task: text.trim() })
      setText(''); setRow({ ...EMPTY, area: row.area }) // the next one is often the same kind of thing
    } catch (err) { setError(`That didn't save: ${err.message}`) }
    setBusy(false)
  }

  return (
    <form className={`wk-add ${open || text ? 'open' : ''}`} onSubmit={add}>
      <div>
        <input aria-label={`Add a task to ${name}`} placeholder="What needs doing?" maxLength={300} value={text} onFocus={() => setOpen(true)} onChange={e => setText(e.target.value)} />
        <button type="button" className="wk-link" onClick={onBringIn}>Bring in</button>
        <button className="btn btn-career" disabled={busy || !text.trim()}>{busy ? 'Adding…' : 'Add'}</button>
      </div>
      {(open || text) && <Fields value={row} onChange={change} cats={cats} goals={goals} />}
      {error && <p className="wk-error" role="alert">{error}</p>}
    </form>
  )
}
