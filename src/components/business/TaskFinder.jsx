import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { Sparkles, Plus, Check } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { addBusinessTask } from '../../lib/businessAssistant'
import { findBusinessTasks } from '../../lib/aiLog'

// Reads rough notes and offers tasks. Nothing is added until someone presses Add.
export default function TaskFinder({ label, text, areaId, extra, sources, space, userId, areas, items, onAdded }) {
  const [found, setFound] = useState(null)
  const [added, setAdded] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function find() {
    setBusy(true)
    setError('')
    try {
      setFound(await findBusinessTasks(userId, { text, space, areas, items, areaId, sources }))
      setAdded([])
    } catch (e) { setError(`Couldn't read them just now: ${e.message}`) }
    setBusy(false)
  }
  async function add(task, i) {
    setAdded(prev => [...prev, i])
    const { error: err } = await addBusinessTask({ ...task, ...extra }, userId, task.priority_level)
    if (err) { setAdded(prev => prev.filter(x => x !== i)); setError(`Couldn't add it: ${err.message}`); return }
    if (task.source_id) await supabase.from('business_dumps').update({ sorted_at: new Date().toISOString() }).eq('id', task.source_id)
    onAdded()
  }

  return (
    <div style={{ marginTop: 14 }}>
      {!found && <button className="btn btn-ghost btn-sm" onClick={find} disabled={busy}><Sparkles size={13} /> {busy ? 'Reading…' : label}</button>}
      {found?.length === 0 && <p style={{ fontSize: 13 }}>No new tasks found in there.</p>}
      {found?.length > 0 && <p style={{ fontSize: 12, marginBottom: 6 }}>Suggested tasks. Check them, then add the ones you want.</p>}
      {found?.cut && <p style={{ fontSize: 12, marginBottom: 6 }}>These notes are very long, so only the first part was read.</p>}
      {found?.map((t, i) => (
        <div key={i} className="flex items-center gap-2" style={{ padding: '8px 0', borderTop: '1px solid var(--border)' }}>
          <span style={{ flex: 1, fontSize: 14 }}>{t.title}<small style={{ display: 'block', fontSize: 12, color: 'var(--text-3)' }}>{[t.area_name, t.role_name, t.owner_name || 'No owner', t.due_date && format(parseISO(t.due_date), 'd MMM')].filter(Boolean).join(' · ')}</small></span>
          <button className={`btn btn-xs ${added.includes(i) ? 'btn-ghost' : 'btn-business'}`} disabled={added.includes(i)} onClick={() => add(t, i)}>{added.includes(i) ? <><Check size={12} /> Added</> : <><Plus size={12} /> Add</>}</button>
        </div>
      ))}
      {error && <p role="alert" style={{ color: 'var(--danger)', fontSize: 13, marginTop: 6 }}>{error}</p>}
    </div>
  )
}
