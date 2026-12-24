import { useEffect, useState } from 'react'
import { ArrowDown, ArrowUp, Check, ChevronDown, FileText, Image, Link2, Sparkles, Star, X } from 'lucide-react'
import { useAutosave } from '../../hooks/useAutosave'
import { lengthOf, table, webLink, write } from '../../lib/learning'
import { summariseStepNotes } from '../../lib/learningClaude'

const FILE_ICONS = { image: Image, pdf: FileText, url: Link2 }

function Writing({ label, value, placeholder, rows, onSave }) {
  const { text, change, flush, state } = useAutosave(value, onSave)
  return (
    <label className="learn-writing">
      <span>{label}<em role="status">{state}</em></span>
      <textarea value={text} rows={Math.max(rows, Math.min(24, text.split('\n').length + Math.floor(text.length / 90) + 1))} placeholder={placeholder} onChange={e => change(e.target.value)} onBlur={flush} />
    </label>
  )
}

function Files({ step, files, onChange }) {
  const [adding, setAdding] = useState(false)
  const [form, setForm] = useState({ type: 'url', url: '', display_name: '' })
  const [problem, setProblem] = useState('')
  async function add(e) {
    e.preventDefault()
    const url = webLink(form.url)
    if (!url) return setProblem("That doesn't look like a web address.")
    try {
      const file = await write(table('attachments').insert({ step_id: step.id, ...form, url }).select().single())
      onChange(f => [...f, file]); setForm({ type: 'url', url: '', display_name: '' }); setAdding(false); setProblem('')
    } catch (err) { setProblem(err.message) }
  }
  async function remove(id) {
    try { await write(table('attachments').delete().eq('id', id)); onChange(f => f.filter(x => x.id !== id)) } catch (err) { setProblem(err.message) }
  }
  return (
    <div className="learn-files">
      {files.map(f => {
        const Icon = FILE_ICONS[f.type] || Link2
        return <span key={f.id}><a href={webLink(f.url) || undefined} target="_blank" rel="noreferrer"><Icon size={14} />{f.display_name || f.url}</a><button onClick={() => remove(f.id)} aria-label={`Remove ${f.display_name || f.url}`}><X size={13} /></button></span>
      })}
      {adding ? (
        <form onSubmit={add}>
          <select aria-label="Kind of link" value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}><option value="url">Link</option><option value="image">Image</option><option value="pdf">PDF or certificate</option></select>
          <input autoFocus aria-label="Web address" value={form.url} onChange={e => setForm({ ...form, url: e.target.value })} placeholder="Paste a link" />
          <input aria-label="Name for the link" value={form.display_name} onChange={e => setForm({ ...form, display_name: e.target.value })} placeholder="Name (optional)" />
          <button className="btn btn-sm btn-learn">Add</button><button type="button" className="btn btn-sm btn-ghost" onClick={() => { setAdding(false); setProblem('') }}>Cancel</button>
        </form>
      ) : <button className="learn-quiet" onClick={() => setAdding(true)}>Add a link</button>}
      {problem && <p className="look-problem" role="alert">{problem}</p>}
    </div>
  )
}

export default function StepRow({ step, files, modules, first, last, open, onOpen, aiEnabled, userId, onUpdate, onDelete, onMove, onFiles, onStart }) {
  const done = step.status === 'Done'
  const [title, setTitle] = useState(step.title)
  const [sure, setSure] = useState(false)
  const [ai, setAi] = useState({ busy: false, text: '', problem: '' })
  const [learned, setLearned] = useState(0)
  useEffect(() => { if (!open) setSure(false) }, [open])

  function rename() {
    const t = title.trim()
    if (!t) setTitle(step.title)
    else if (t !== step.title) onUpdate(step.id, { title: t }).catch(() => {})
  }
  async function summarise() {
    setAi({ busy: true, text: '', problem: '' })
    try { setAi({ busy: false, problem: '', text: await summariseStepNotes({ stepTitle: step.title, notes: step.notes, reflectionNotes: step.reflection_notes, userId }) }) } catch (e) { setAi({ busy: false, text: '', problem: e.message }) }
  }
  async function keep() {
    try {
      await onUpdate(step.id, { reflection_notes: [step.reflection_notes, ai.text].filter(Boolean).join('\n\n') })
      setLearned(n => n + 1); setAi({ busy: false, text: '', problem: '' })
    } catch (e) { setAi(a => ({ ...a, problem: e.message })) }
  }
  const preview = !open && (step.notes || step.reflection_notes || step.description || '').replace(/^•\s*/gm, '').replace(/\s+/g, ' ').trim()

  return (
    <li className={`learn-step ${done ? 'done' : ''} ${open ? 'open' : ''}`}>
      <div className="learn-step-top">
        <button className="learn-tick" aria-pressed={done} aria-label={done ? `Mark ${step.title} as not done` : `Mark ${step.title} as done`} onClick={() => onUpdate(step.id, { status: done ? 'In progress' : 'Done' }).catch(() => {})}>{done && <Check size={14} strokeWidth={3} />}</button>
        {open
          ? <input className="learn-title" aria-label="Name" value={title} onChange={e => setTitle(e.target.value)} onBlur={rename} onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} />
          : <button className="learn-name" onClick={onOpen}><b>{step.title}</b>{preview && <small>{preview}</small>}</button>}
        {step.estimated_minutes > 0 && <span className="learn-length">{lengthOf(step.estimated_minutes)}</span>}
        {!onStart && <button className="learn-star" aria-pressed={step.is_weekly_focus} title={step.is_weekly_focus ? 'Take out of this week' : 'Focus on this week'} aria-label={step.is_weekly_focus ? 'Take out of this week' : 'Focus on this week'} onClick={() => onUpdate(step.id, { is_weekly_focus: !step.is_weekly_focus }).catch(() => {})}><Star size={16} fill={step.is_weekly_focus ? 'currentColor' : 'none'} /></button>}
        <button className="learn-chevron" aria-expanded={open} aria-label={open ? 'Close' : 'Open'} onClick={onOpen}><ChevronDown size={17} /></button>
      </div>
      {open && (
        <div className="learn-step-body">
          {step.description && <p className="learn-about">{step.description}</p>}
          <Writing label="Notes" rows={onStart ? 4 : 7} value={step.notes} placeholder="Write as you go" onSave={notes => onUpdate(step.id, { notes })} />
          {!onStart && <Writing key={learned} label="What I'm taking from it" rows={3} value={step.reflection_notes} placeholder="The bit worth remembering" onSave={reflection_notes => onUpdate(step.id, { reflection_notes })} />}
          {aiEnabled && !onStart && (step.notes || step.reflection_notes) && !ai.text && <button className="learn-quiet" disabled={ai.busy} onClick={summarise}><Sparkles size={14} /> {ai.busy ? 'Reading your notes…' : 'Sum up my notes'}</button>}
          {ai.text && <div className="learn-ai"><p>{ai.text}</p><button className="btn btn-sm btn-learn" onClick={keep}>Add to what I'm taking from it</button><button className="btn btn-sm btn-ghost" onClick={() => setAi({ busy: false, text: '', problem: '' })}>No thanks</button></div>}
          {ai.problem && <p className="look-problem" role="alert">{ai.problem}</p>}
          <Files step={step} files={files} onChange={onFiles} />
          {onStart && <button className="btn btn-sm btn-learn" onClick={onStart}>Turn into a folder</button>}
          <div className="learn-step-foot">
            {modules.length > 0 && <select aria-label="Section" value={step.module_id || ''} onChange={e => onUpdate(step.id, { module_id: e.target.value || null }).catch(() => {})}><option value="">No section</option>{modules.map(m => <option key={m.id} value={m.id}>{m.title}</option>)}</select>}
            <button disabled={first} onClick={() => onMove(step.id, -1)}><ArrowUp size={14} /> Up</button>
            <button disabled={last} onClick={() => onMove(step.id, 1)}><ArrowDown size={14} /> Down</button>
            {sure ? <span>Delete this and its notes? <button className="danger" onClick={() => onDelete(step.id)}>Delete</button><button onClick={() => setSure(false)}>Keep</button></span> : <button className="danger" onClick={() => setSure(true)}>Delete</button>}
          </div>
        </div>
      )}
    </li>
  )
}
