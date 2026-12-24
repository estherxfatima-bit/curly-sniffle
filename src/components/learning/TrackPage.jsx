import { useEffect, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { ArrowLeft, ExternalLink, Lock, Sparkles, X } from 'lucide-react'
import { useAutosave } from '../../hooks/useAutosave'
import { RESOURCE_TYPES, doneOf, inOrder, stateOf, table, webLink, write } from '../../lib/learning'
import PlanPanel from './PlanPanel'
import StepRow from './StepRow'
import TrackForm from './TrackForm'

function AddLine({ placeholder, onAdd }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault()
    if (!text.trim() || busy) return
    setBusy(true)
    try { await onAdd(text.trim()); setText('') } catch { /* shown at the top */ }
    setBusy(false)
  }
  return <form className="learn-add" onSubmit={submit}><input aria-label={placeholder} value={text} onChange={e => setText(e.target.value)} placeholder={placeholder} /><button className="btn btn-learn" disabled={!text.trim() || busy}>Add</button></form>
}

function Resources({ track, items, onChange }) {
  const blank = { title: '', type: 'Course', url: '', platform: '', cost: '', notes: '' }
  const [form, setForm] = useState(null)
  const [problem, setProblem] = useState('')
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  async function add(e) {
    e.preventDefault()
    if (!form.title.trim()) return
    if (form.url.trim() && !webLink(form.url)) return setProblem("That link doesn't look like a web address.")
    try {
      const r = await write(table('resources').insert({ ...form, track_id: track.id, title: form.title.trim(), url: webLink(form.url), cost: form.cost === '' ? null : Number(form.cost) }).select().single())
      onChange(l => [...l, r]); setForm(null); setProblem('')
    } catch (err) { setProblem(err.message) }
  }
  async function remove(id) { try { await write(table('resources').delete().eq('id', id)); onChange(l => l.filter(r => r.id !== id)) } catch (err) { setProblem(err.message) } }
  return (
    <section className="card learn-side">
      <h3>To read and watch</h3>
      {items.map(r => {
        const link = webLink(r.url)
        const about = [r.type, r.platform, r.cost > 0 && `£${r.cost}`].filter(Boolean).join(', ')
        return <div className="learn-resource" key={r.id}><div>{link ? <a href={link} target="_blank" rel="noreferrer">{r.title} <ExternalLink size={12} /></a> : <b>{r.title}</b>}<small>{about}</small>{r.notes && <p>{r.notes}</p>}</div><button aria-label={`Remove ${r.title}`} onClick={() => remove(r.id)}><X size={14} /></button></div>
      })}
      {form ? (
        <form className="learn-resource-form" onSubmit={add}>
          <input autoFocus aria-label="Name" value={form.title} onChange={e => set('title', e.target.value)} placeholder="Name" />
          <input aria-label="Link" value={form.url} onChange={e => set('url', e.target.value)} placeholder="Link (optional)" />
          <select aria-label="Type" value={form.type} onChange={e => set('type', e.target.value)}>{RESOURCE_TYPES.map(t => <option key={t}>{t}</option>)}</select>
          <input aria-label="Where it is" value={form.platform} onChange={e => set('platform', e.target.value)} placeholder="Where, e.g. YouTube" />
          <input aria-label="Cost in pounds" type="number" min="0" step="0.01" value={form.cost} onChange={e => set('cost', e.target.value)} placeholder="Cost £" />
          <input aria-label="Notes" value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="Note to self" />
          <div><button className="btn btn-sm btn-learn" disabled={!form.title.trim()}>Add</button><button type="button" className="btn btn-sm btn-ghost" onClick={() => { setForm(null); setProblem('') }}>Cancel</button></div>
        </form>
      ) : <button className="learn-quiet" onClick={() => setForm(blank)}>Add something</button>}
      {problem && <p className="look-problem" role="alert">{problem}</p>}
    </section>
  )
}

function TrackNotes({ track, onSaved }) {
  const { text, change, flush, state } = useAutosave(track.notes_text, async notes_text => { await write(table('tracks').update({ notes_text }).eq('id', track.id)); onSaved({ notes_text }) })
  return <section className="card learn-side"><h3>Loose thoughts</h3><textarea aria-label="Loose thoughts" value={text} rows={Math.max(5, Math.min(20, text.split('\n').length + Math.floor(text.length / 45) + 1))} onChange={e => change(e.target.value)} onBlur={flush} placeholder="Anything that doesn't belong to one step" /><em role="status">{state}</em></section>
}

export default function TrackPage({ track, goals, aiEnabled, userId, openStep, onBack, onChange, onDelete }) {
  const [data, setData] = useState(null)
  const [files, setFiles] = useState([])
  const [open, setOpen] = useState(openStep || null)
  const [editing, setEditing] = useState(false)
  const [planning, setPlanning] = useState(false)
  const [problem, setProblem] = useState('')

  async function load() {
    const [steps, modules, resources] = await Promise.all([
      write(table('steps').select('*').eq('track_id', track.id)),
      write(table('modules').select('*').eq('track_id', track.id).order('sort_order')),
      write(table('resources').select('*').eq('track_id', track.id).order('created_at')),
    ])
    if (steps.length) setFiles(await write(table('attachments').select('*').in('step_id', steps.map(s => s.id)).order('created_at')))
    setData({ steps: inOrder(steps), modules, resources })
  }
  useEffect(() => {
    let live = true
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load().catch(() => live && setProblem("This didn't load. Check your connection and refresh the page."))
    return () => { live = false }
  }, [track.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const fail = e => { setProblem(e.message); throw e }
  const setSteps = fn => setData(d => ({ ...d, steps: fn(d.steps) }))

  async function addStep(title, module_id = null) {
    const sort_order = Math.max(-1, ...data.steps.map(s => s.sort_order)) + 1
    const step = await write(table('steps').insert({ track_id: track.id, title, module_id, sort_order }).select().single()).catch(fail)
    setProblem(''); setSteps(l => [...l, step]); setOpen(step.id)
  }
  async function updateStep(id, patch) {
    const before = data.steps.find(s => s.id === id)
    setSteps(l => l.map(s => s.id === id ? { ...s, ...patch } : s))
    try { await write(table('steps').update(patch).eq('id', id)); setProblem('') } catch (e) {
      // Typed notes stay on screen to be saved again; everything else goes back.
      if (!('notes' in patch || 'reflection_notes' in patch)) setSteps(l => l.map(s => s.id === id ? before : s))
      fail(e)
    }
  }
  async function deleteStep(id) {
    try { await write(table('steps').delete().eq('id', id)); setSteps(l => l.filter(s => s.id !== id)); setOpen(null); setProblem('') } catch (e) { setProblem(e.message) }
  }
  // Moves within its own section, never past steps you can't see beside it.
  async function moveStep(id, by) {
    const step = data.steps.find(s => s.id === id)
    const near = data.steps.filter(s => sectionOf(s) === sectionOf(step))
    const other = near[near.indexOf(step) + by]
    if (!other) return
    const before = data.steps
    const next = [...before]
    next[before.indexOf(step)] = other
    next[before.indexOf(other)] = step
    const changed = next.map((s, i) => ({ ...s, sort_order: i })).filter(s => before.find(b => b.id === s.id).sort_order !== s.sort_order)
    setSteps(() => next.map((s, i) => ({ ...s, sort_order: i })))
    try { await Promise.all(changed.map(s => write(table('steps').update({ sort_order: s.sort_order }).eq('id', s.id)))); setProblem('') } catch (e) { setSteps(() => before); setProblem(e.message) }
  }
  async function addModule(title) {
    const m = await write(table('modules').insert({ track_id: track.id, title, sort_order: data.modules.length }).select().single()).catch(fail)
    setData(d => ({ ...d, modules: [...d.modules, m] }))
  }
  async function saveTrack(patch) { await write(table('tracks').update(patch).eq('id', track.id)); onChange(patch); setEditing(false) }

  async function addPlan({ steps, modules, resources }) {
    const from = Math.max(-1, ...data.steps.map(s => s.sort_order)) + 1
    const row = (s, i, module_id = null) => ({ track_id: track.id, module_id, title: s.title, description: s.description || null, estimated_minutes: s.estimated_minutes || null, sort_order: from + i })
    const rows = steps.map((s, i) => row(s, i))
    if (modules.length) {
      const made = await write(table('modules').insert(modules.map((m, i) => ({ track_id: track.id, title: m.title, description: m.description || null, sort_order: data.modules.length + i }))).select())
      for (const [i, m] of modules.entries()) for (const l of m.lessons) rows.push(row(l, rows.length, made.find(x => x.sort_order === data.modules.length + i).id))
    }
    if (rows.length) await write(table('steps').insert(rows))
    if (resources.length) await write(table('resources').insert(resources.map(r => ({ track_id: track.id, title: r.title, type: RESOURCE_TYPES.find(t => (r.type || '').toLowerCase().startsWith(t.toLowerCase())) || 'Other', url: webLink(r.url), platform: r.platform || null, notes: r.why || null }))))
    await load()
  }

  const modules = data?.modules || []
  const sectionOf = s => modules.some(m => m.id === s.module_id) ? s.module_id : null
  const steps = data?.steps || []
  const sections = track.curriculum_mode === 'structured' || modules.length > 0
  const loose = steps.filter(s => !sectionOf(s))
  const list = items => (
    <ul className="learn-steps">{items.map((s, i) => (
      <StepRow key={s.id} step={s} files={files.filter(f => f.step_id === s.id)} modules={modules} first={i === 0} last={i === items.length - 1} open={open === s.id} onOpen={() => setOpen(open === s.id ? null : s.id)}
        aiEnabled={aiEnabled} userId={userId} onUpdate={updateStep} onDelete={deleteStep} onMove={moveStep} onFiles={setFiles} />
    ))}</ul>
  )
  const pictures = files.filter(f => f.type === 'image' && webLink(f.url))
  const done = doneOf(steps)

  return (
    <div className="learn">
      <button className="learn-back" onClick={onBack}><ArrowLeft size={15} /> Learning</button>
      {editing ? <TrackForm track={track} goals={goals} sections={modules.length > 0} onSave={saveTrack} onCancel={() => setEditing(false)} onDelete={onDelete} /> : (
        <header className="learn-head">
          <div><h1>{track.name.trim()}</h1>
            {track.why_text && <p>{track.why_text}</p>}
            <small>{[stateOf(track, steps), track.category, track.target_date && `finish by ${format(parseISO(track.target_date), 'd MMM yyyy')}`].filter(Boolean).join(', ')}{track.private && <><Lock size={12} /> hidden from partners</>}</small></div>
          <button className="btn btn-ghost" onClick={() => setEditing(true)}>Edit</button>
        </header>
      )}
      {problem && <p className="look-problem" role="alert">{problem}</p>}
      {!data ? !problem && <p>Loading…</p> : (
        <div className="learn-columns">
          <div>
            <section className="card">
              <div className="learn-section"><h3>Steps and notes</h3>{steps.length > 0 && <span>{done} of {steps.length} done</span>}{aiEnabled && <button className="learn-quiet" onClick={() => setPlanning(true)}><Sparkles size={14} /> Plan this for me</button>}</div>
              {steps.length > 0 && <div className="learn-bar"><i style={{ width: `${done / steps.length * 100}%` }} /></div>}
              {(!sections || loose.length > 0) && list(loose)}
              {!steps.length && <p className="learn-none">Add a talk you watched, a chapter, a lesson, or something to try. Open it to write notes.</p>}
              <AddLine placeholder="Add a step or something you're taking notes on" onAdd={t => addStep(t)} />
            </section>
            {modules.map(m => {
              const mine = steps.filter(s => s.module_id === m.id)
              return <section className="card" key={m.id}><div className="learn-section"><h3>{m.title}</h3>{mine.length > 0 && <span>{doneOf(mine)} of {mine.length} done</span>}</div>{m.description && <p className="learn-about">{m.description}</p>}{list(mine)}<AddLine placeholder={`Add to ${m.title}`} onAdd={t => addStep(t, m.id)} /></section>
            })}
            {sections && <AddLine placeholder="Add a section" onAdd={addModule} />}
          </div>
          <div>
            <TrackNotes track={track} onSaved={onChange} />
            <Resources track={track} items={data.resources} onChange={fn => setData(d => ({ ...d, resources: fn(d.resources) }))} />
            {pictures.length > 0 && <section className="card learn-side"><h3>Pictures</h3><div className="learn-pictures">{pictures.map(f => <a key={f.id} href={webLink(f.url)} target="_blank" rel="noreferrer"><img src={webLink(f.url)} alt={f.display_name || ''} />{f.display_name}</a>)}</div></section>}
          </div>
        </div>
      )}
      {planning && <PlanPanel track={track} resources={data.resources} userId={userId} onAdd={addPlan} onClose={() => setPlanning(false)} />}
    </div>
  )
}
