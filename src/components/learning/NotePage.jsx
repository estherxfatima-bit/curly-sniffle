import { useEffect, useRef, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { ArrowDown, ArrowLeft, ArrowUp, Check, Sparkles, Star, Trash2 } from 'lucide-react'
import { lengthOf } from '../../lib/learning'
import { summariseStepNotes } from '../../lib/learningClaude'
import Attachments from './Attachments'
import Writing from './Writing'

// One note, opened up: the title, room to write, and what you're keeping from it.
export default function NotePage({ step, fresh, files, modules, first, last, aiEnabled, userId, onBack, onUpdate, onDelete, onMove, onFiles }) {
  const done = step.status === 'Done'
  const [title, setTitle] = useState(step.title)
  const [sure, setSure] = useState(false)
  const [ai, setAi] = useState({ busy: false, text: '', problem: '' })
  const [kept, setKept] = useState(0)
  const name = useRef(null)
  useEffect(() => { if (fresh) { name.current.focus(); name.current.select() } }, [fresh])
  const set = patch => onUpdate(step.id, patch).catch(() => {})

  function rename() {
    const t = title.replace(/\s+/g, ' ').trim()
    setTitle(t || step.title)
    if (t && t !== step.title) set({ title: t })
  }
  async function summarise() {
    setAi({ busy: true, text: '', problem: '' })
    try { setAi({ busy: false, problem: '', text: await summariseStepNotes({ stepTitle: step.title, notes: step.notes, reflectionNotes: step.reflection_notes, userId }) }) } catch (e) { setAi({ busy: false, text: '', problem: e.message }) }
  }
  async function keep() {
    try {
      await onUpdate(step.id, { reflection_notes: [step.reflection_notes, ai.text].filter(Boolean).join('\n\n') })
      setKept(n => n + 1); setAi({ busy: false, text: '', problem: '' })
    } catch (e) { setAi(a => ({ ...a, problem: e.message })) }
  }
  return (
    <article className="card learn-page">
      <button className="learn-back learn-only-small" onClick={onBack}><ArrowLeft size={15} /> All entries</button>
      <div className="learn-page-bar">
        <button className="learn-chip" aria-pressed={done} onClick={() => set({ status: done ? 'In progress' : 'Done' })}><Check size={15} /> {done ? 'Done' : 'Mark as done'}</button>
        <button className="learn-chip" aria-pressed={step.is_weekly_focus} onClick={() => set({ is_weekly_focus: !step.is_weekly_focus })}><Star size={15} fill={step.is_weekly_focus ? 'currentColor' : 'none'} /> This week</button>
        {modules.length > 0 && <select aria-label="Section" value={step.module_id || ''} onChange={e => set({ module_id: e.target.value || null })}><option value="">General</option>{modules.map(m => <option key={m.id} value={m.id}>{m.title}</option>)}</select>}
        {step.estimated_minutes > 0 && <span>About {lengthOf(step.estimated_minutes)}</span>}
        <div>
          {sure ? <span>Delete this and its notes? <button className="danger" onClick={() => onDelete(step.id)}>Delete</button> <button onClick={() => setSure(false)}>Keep</button></span> : <>
            <button className="btn-icon" disabled={first} aria-label="Move up" title="Move up" onClick={() => onMove(step.id, -1)}><ArrowUp size={16} /></button>
            <button className="btn-icon" disabled={last} aria-label="Move down" title="Move down" onClick={() => onMove(step.id, 1)}><ArrowDown size={16} /></button>
            <button className="btn-icon" aria-label="Delete" title="Delete" onClick={() => setSure(true)}><Trash2 size={16} /></button></>}
        </div>
      </div>
      <textarea ref={name} className="learn-page-title" aria-label="Title" rows={1} value={title} onChange={e => setTitle(e.target.value)} onBlur={rename} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.closest('article').querySelector('.quiet textarea').focus() } }} />
      <time className="note-date" dateTime={step.created_at}>{format(parseISO(step.created_at), 'EEEE d MMMM yyyy, HH:mm')}</time>
      <div className="learn-page-in">
        <div>
          {step.description && <p className="learn-about">{step.description}</p>}
          <Writing quiet label="Notes" rows={12} value={step.notes} placeholder="Start writing" onSave={notes => onUpdate(step.id, { notes })} />
        </div>
        <aside>
          <div className="learn-keep">
            <Writing key={kept} label="What I'm taking from it" rows={3} wide={46} value={step.reflection_notes} placeholder="The bit worth remembering" onSave={reflection_notes => onUpdate(step.id, { reflection_notes })} />
            {aiEnabled && (step.notes || step.reflection_notes) && !ai.text && <button className="learn-quiet" disabled={ai.busy} onClick={summarise}><Sparkles size={14} /> {ai.busy ? 'Reading your notes…' : 'Sum up my notes'}</button>}
            {ai.text && <div className="learn-ai"><p>{ai.text}</p><button className="btn btn-sm btn-learn" onClick={keep}>Keep it</button><button className="btn btn-sm btn-ghost" onClick={() => setAi({ busy: false, text: '', problem: '' })}>No thanks</button></div>}
            {ai.problem && <p className="look-problem" role="alert">{ai.problem}</p>}
          </div>
          <Attachments step={step} files={files} userId={userId} onChange={onFiles} />
        </aside>
      </div>
    </article>
  )
}
