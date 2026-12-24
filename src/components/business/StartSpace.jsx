import { useState } from 'react'
import { supabase } from '../../lib/supabase'

export default function StartSpace({ defaultName, onCreated, onCancel }) {
  const [form, setForm] = useState({ name: '', me: defaultName, areas: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  async function submit(e) {
    e.preventDefault()
    if (!form.name.trim()) { setError('Give your business a name.'); return }
    setBusy(true)
    const { data, error: err } = await supabase.rpc('create_business_space', {
      p_name: form.name, p_display_name: form.me, p_areas: form.areas.split(',').map(a => a.trim()).filter(Boolean),
    })
    setBusy(false)
    if (err) setError(`Couldn't create it: ${err.message}`)
    else onCreated(data)
  }

  return (
    <form className="card" onSubmit={submit} style={{ maxWidth: 480 }}>
      <h2 style={{ fontSize: '1.35rem' }}>Start a business space</h2>
      <p style={{ fontSize: 13, margin: '6px 0 18px' }}>One place for your tasks, money and notes. Only people you add can see it.</p>
      <div className="form-group"><label htmlFor="s-name">Business name</label><input id="s-name" value={form.name} onChange={e => set('name', e.target.value)} /></div>
      <div className="form-group"><label htmlFor="s-me">Your name</label><input id="s-me" value={form.me} onChange={e => set('me', e.target.value)} /></div>
      <div className="form-group"><label htmlFor="s-areas">Parts of the business, separated by commas</label><input id="s-areas" value={form.areas} onChange={e => set('areas', e.target.value)} placeholder="Clients, Shop" /></div>
      <p style={{ fontSize: 12, marginBottom: 14 }}>A Money & admin area is added for you.</p>
      {error && <p role="alert" style={{ color: 'var(--danger)', fontSize: 13, marginBottom: 10 }}>{error}</p>}
      <div className="flex gap-2">
        <button type="submit" className="btn btn-business" disabled={busy}>{busy ? 'Creating…' : 'Create'}</button>
        {onCancel && <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  )
}
