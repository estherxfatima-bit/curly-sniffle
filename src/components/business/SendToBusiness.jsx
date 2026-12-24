import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { format } from 'date-fns'
import { X, Building2 } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { useBusinessSpaces } from '../../hooks/useBusinessSpaces'
import useLockBodyScroll from '../../hooks/useLockBodyScroll'
import { sendToBusiness } from '../../lib/businessPull'
import { guessRole } from '../../lib/businessRoles'
import { familyName } from '../../lib/business'

// Turns one of your own to-dos (from="day") or weekly tasks (from="week") into
// a business task. Yours stays where it is, linked, so either tick finishes both.
export default function SendToBusiness({ from, source, onSent, onClose }) {
  useLockBodyScroll()
  const { user, session } = useAuth()
  const { spaces } = useBusinessSpaces()
  const today = format(new Date(), 'yyyy-MM-dd')
  const steps = source.subtasks || []
  const [areas, setAreas] = useState([])
  const [projects, setProjects] = useState([])
  const [form, setForm] = useState({
    title: (from === 'day' ? source.text : source.specific_task) || '',
    area_id: '', project_id: '', owner_id: user.id,
    due_date: from === 'day' ? (source.date > today ? source.date : today) : '',
    priority_level: source.priority_level || null, withSteps: true,
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = patch => setForm(prev => ({ ...prev, ...patch }))

  useEffect(() => {
    let live = true
    Promise.all([
      supabase.from('business_areas').select('*').order('sort_order'),
      supabase.from('business_projects').select('id, name, space_id, status').order('name'),
    ]).then(([a, p]) => {
      if (!live) return
      if (a.error || p.error) { setError(`Couldn't load your areas: ${(a.error || p.error).message}`); return }
      setAreas(a.data)
      setProjects(p.data.filter(x => x.status !== 'done'))
    })
    return () => { live = false }
  }, [])

  const area = areas.find(a => a.id === form.area_id)
  const space = spaces.find(s => s.id === area?.space_id)
  const others = (space || spaces[0])?.members.filter(m => m.user_id !== user.id).map(m => m.display_name) || []

  async function submit(e) {
    e.preventDefault()
    if (!form.title.trim() || !area || saving) return
    setSaving(true)
    setError('')
    const role = guessRole(area, form.title)
    const { data, error: err } = await sendToBusiness({
      from, source, userId: user.id, token: session?.access_token, space,
      values: {
        space_id: area.space_id, area_id: area.id, project_id: form.project_id || null,
        title: form.title.trim(), owner_id: form.owner_id || null, due_date: form.due_date || null,
        priority_level: form.priority_level, subtasks: form.withSteps ? steps : [], ...(role ? { labels: [role.name], section_id: role.section_id || null } : {}),
      },
    })
    setSaving(false)
    if (err) { setError(`Couldn't send it: ${err.message}. Nothing was changed.`); return }
    onSent(data)
    onClose()
  }

  const field = { display: 'block', fontSize: 12, marginBottom: 10 }
  return createPortal(
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.35)', zIndex: 1300, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }} onClick={onClose}>
      <form className="card" role="dialog" aria-label="Send to business" style={{ width: '100%', maxWidth: 420, maxHeight: '85vh', overflow: 'auto', padding: 18 }} onClick={e => e.stopPropagation()} onSubmit={submit}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="flex items-center gap-2" style={{ fontSize: '0.95rem' }}><Building2 size={14} color="var(--business)" /> Send to business</h3>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close"><X size={15} /></button>
        </div>
        <label style={field}>Task<input value={form.title} onChange={e => set({ title: e.target.value })} /></label>
        <label style={field}>Business
          <select value={form.area_id} onChange={e => set({ area_id: e.target.value, project_id: '', owner_id: user.id })}>
            <option value="">Choose one…</option>
            {areas.map(a => <option key={a.id} value={a.id}>{a.name}{spaces.length > 1 ? ` (${familyName(spaces.find(s => s.id === a.space_id), user.id)})` : ''}</option>)}
          </select>
        </label>
        {area && projects.some(p => p.space_id === area.space_id) && (
          <label style={field}>Project
            <select value={form.project_id} onChange={e => set({ project_id: e.target.value })}>
              <option value="">None</option>
              {projects.filter(p => p.space_id === area.space_id).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </label>
        )}
        <div className="flex gap-2">
          <label style={{ ...field, flex: 1 }}>Owner
            <select value={form.owner_id} onChange={e => set({ owner_id: e.target.value })}>
              {(space || spaces[0])?.members.map(m => <option key={m.user_id} value={m.user_id}>{m.user_id === user.id ? 'Me' : m.display_name}</option>)}
              <option value="">No owner</option>
            </select>
          </label>
          <label style={{ ...field, flex: 1 }}>Due<input type="date" value={form.due_date} onChange={e => set({ due_date: e.target.value })} /></label>
        </div>
        {steps.length > 0 && <label className="flex items-center gap-2" style={{ fontSize: 13, marginBottom: 10 }}><input type="checkbox" checked={form.withSteps} onChange={e => set({ withSteps: e.target.checked })} /> Copy its {steps.length === 1 ? 'subtask' : `${steps.length} subtasks`}</label>}
        <p style={{ fontSize: 12, marginBottom: 12 }}>It stays in your {from}, and ticking either one finishes both.{others.length > 0 && ` ${others.join(' and ')} will see the task.`} Your notes aren't copied.</p>
        {error && <p role="alert" style={{ color: 'var(--danger)', fontSize: 13, marginBottom: 10 }}>{error}</p>}
        <button className="btn btn-career" style={{ color: '#fff' }} disabled={!area || !form.title.trim() || saving}>{saving ? 'Sending…' : 'Send to business'}</button>
      </form>
    </div>,
    document.body,
  )
}
