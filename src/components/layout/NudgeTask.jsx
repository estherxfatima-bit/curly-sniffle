import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import { PRIORITY_LABELS, PRIORITY_LEVELS } from '../../lib/constants'
import { aboutNudge, addFromNudge, setTaskPriority } from '../../lib/nudgeTask'

const Priority = ({ value, onChange, disabled }) => (
  <label className="nudge-priority">Priority
    <select value={value || ''} disabled={disabled} onChange={e => onChange(e.target.value)}>
      <option value="">No priority</option>
      {PRIORITY_LEVELS.map(p => <option key={p} value={p}>{PRIORITY_LABELS[p]}</option>)}
    </select>
  </label>
)

// The part of a nudge you can act on. About a task: change its priority. About
// an empty list: put a task on your daily list. onSee opens a to-do by its id.
export default function NudgeTask({ alert, userId, onSee }) {
  const [about, setAbout] = useState(null)
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const { id, link } = alert
  useEffect(() => {
    let here = true
    aboutNudge(alert, userId).then(a => here && setAbout(a)).catch(() => {}) // the nudge still reads fine without it
    return () => { here = false }
  }, [id, link, userId]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!about) return null

  async function save(work) {
    setBusy(true); setProblem('')
    try { await work() } catch { setProblem("That didn't save. Check your connection and try again.") }
    setBusy(false)
  }
  const add = e => {
    e.preventDefault()
    const text = form.text.trim()
    if (text) save(async () => { const added = await addFromNudge(alert, userId, { ...form, text }); setForm(null); setAbout({ added }); onSee(added) })
  }
  const pick = priority => save(async () => { await setTaskPriority(about.task, priority); setAbout({ task: { ...about.task, priority } }) })
  return (
    <div className="nudge-task">
      {about.task && !about.task.done && <Priority value={about.task.priority} onChange={pick} disabled={busy} />}
      {about.task?.done && <p>This one is already done.</p>}
      {about.added && <p>On your daily list. <button type="button" onClick={() => onSee(about.added)}>See it</button></p>}
      {about.empty && !form && <button type="button" className="btn btn-ghost" onClick={() => setForm({ text: about.empty, priority: '' })}><Plus size={15} /> Add to daily list</button>}
      {about.empty && form && (
        <form onSubmit={add}>
          <input autoFocus aria-label="Task" maxLength={300} value={form.text} onChange={e => setForm({ ...form, text: e.target.value })} />
          <Priority value={form.priority} onChange={priority => setForm({ ...form, priority })} />
          <button className="btn btn-career" disabled={busy || !form.text.trim()}>Add</button>
          <button type="button" className="btn btn-ghost" onClick={() => setForm(null)}>Cancel</button>
        </form>
      )}
      {problem && <p role="alert" className="look-problem">{problem}</p>}
    </div>
  )
}
