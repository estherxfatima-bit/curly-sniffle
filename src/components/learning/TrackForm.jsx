import { useState } from 'react'
import { FolderPicker } from './TopicFolder'
import { CATEGORIES } from '../../lib/learning'

const EMPTY = { name: '', category: CATEGORIES[0], why_text: '', goal_id: '', status: 'Not started', target_date: '', curriculum_mode: 'freeform', private: false }

// Used to start a track and to change one. Only the name is needed.
export default function TrackForm({ track, goals, sections, userId, cover, onCover, onSave, onCancel, onDelete }) {
  const [form, setForm] = useState(() => track ? Object.fromEntries(Object.keys(EMPTY).map(k => [k, track[k] ?? EMPTY[k]])) : EMPTY)
  const [more, setMore] = useState(!!track)
  const [busy, setBusy] = useState(false)
  const [sure, setSure] = useState(false)
  const [problem, setProblem] = useState('')
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  async function submit(e) {
    e.preventDefault()
    if (!form.name.trim()) return
    setBusy(true); setProblem('')
    try { await onSave({ ...form, name: form.name.trim(), goal_id: form.goal_id || null, target_date: form.target_date || null }) } catch (err) { setProblem(err.message); setBusy(false) }
  }
  return (
    <form className="card learn-form" onSubmit={submit}>
      <label>What do you want to learn?<input autoFocus value={form.name} onChange={e => set('name', e.target.value)} placeholder="e.g. Colour grading" /></label>
      <label>Why? (optional)<textarea rows={2} value={form.why_text} onChange={e => set('why_text', e.target.value)} placeholder="A line to remind yourself" /></label>
      {more ? (
        <div className="learn-form-more">
          <label>Type<select value={form.category} onChange={e => set('category', e.target.value)}>{CATEGORIES.map(c => <option key={c}>{c}</option>)}</select></label>
          <label>Finish by<input type="date" value={form.target_date} onChange={e => set('target_date', e.target.value)} /></label>
          {goals.length > 0 && <label>Goal<select value={form.goal_id} onChange={e => set('goal_id', e.target.value)}><option value="">None</option>{goals.map(g => <option key={g.id} value={g.id}>{g.primary_goal}</option>)}</select></label>}
          {track && <label>Where it's at<select value={form.status === 'On hold' || form.status === 'Complete' ? form.status : 'open'} onChange={e => set('status', e.target.value === 'open' ? 'In progress' : e.target.value)}><option value="open">Active</option><option value="On hold">On hold</option><option value="Complete">Finished</option></select></label>}
          <label className="tick"><input type="checkbox" checked={form.curriculum_mode === 'structured' || sections} disabled={sections} onChange={e => set('curriculum_mode', e.target.checked ? 'structured' : 'freeform')} />Split it into sections</label>
          <label className="tick"><input type="checkbox" checked={form.private} onChange={e => set('private', e.target.checked)} />Hide from my partners</label>
        </div>
      ) : <button type="button" className="learn-quiet" onClick={() => setMore(true)}>More options</button>}
      {track && <div><p className="learn-label">Folder</p><FolderPicker id={track.id} cover={cover} userId={userId} onPick={onCover} /></div>}
      {problem && <p className="look-problem" role="alert">{problem}</p>}
      <div className="learn-form-foot">
        <button className="btn btn-learn" disabled={busy || !form.name.trim()}>{busy ? 'Saving…' : track ? 'Save' : 'Start'}</button>
        <button type="button" className="btn btn-ghost" onClick={onCancel}>Cancel</button>
        {track && (sure
          ? <span>Delete it and all its notes? <button type="button" className="danger" onClick={() => onDelete().catch(err => setProblem(err.message))}>Delete</button><button type="button" onClick={() => setSure(false)}>Keep</button></span>
          : <button type="button" className="danger" onClick={() => setSure(true)}>Delete</button>)}
      </div>
    </form>
  )
}
