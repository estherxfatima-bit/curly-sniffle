import { useState } from 'react'
import { ArrowDown, ArrowUp, Check, ChevronDown } from 'lucide-react'
import Attachments from './Attachments'
import Writing from './Writing'

// One topic on the research list. It opens in place for notes and links.
export default function StepRow({ step, files, first, last, open, onOpen, userId, onUpdate, onDelete, onMove, onFiles, onStart }) {
  const done = step.status === 'Done'
  const [title, setTitle] = useState(step.title)
  const [sure, setSure] = useState(false)
  const toggle = () => { setSure(false); onOpen() }
  function rename() {
    const t = title.trim()
    if (!t) setTitle(step.title)
    else if (t !== step.title) onUpdate(step.id, { title: t }).catch(() => {})
  }
  const preview = !open && (step.notes || '').replace(/\s+/g, ' ').trim()
  return (
    <li className={`learn-step ${done ? 'done' : ''} ${open ? 'open' : ''}`}>
      <div className="learn-step-top">
        <button className="learn-tick" aria-pressed={done} aria-label={done ? `Mark ${step.title} as not done` : `Mark ${step.title} as done`} onClick={() => onUpdate(step.id, { status: done ? 'In progress' : 'Done' }).catch(() => {})}>{done && <Check size={14} strokeWidth={3} />}</button>
        {open
          ? <input className="learn-title" aria-label="Name" value={title} onChange={e => setTitle(e.target.value)} onBlur={rename} onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} />
          : <button className="learn-name" onClick={toggle}><b>{step.title}</b>{preview && <small>{preview}</small>}</button>}
        <button className="learn-chevron" aria-expanded={open} aria-label={open ? 'Close' : 'Open'} onClick={toggle}><ChevronDown size={17} /></button>
      </div>
      {open && (
        <div className="learn-step-body">
          <Writing label="Notes" rows={4} wide={42} value={step.notes} placeholder="Write as you go" onSave={notes => onUpdate(step.id, { notes })} />
          <Attachments step={step} files={files} userId={userId} onChange={onFiles} />
          <button className="btn btn-sm btn-learn" onClick={onStart}>Turn into a folder</button>
          <div className="learn-step-foot">
            <button disabled={first} onClick={() => onMove(step.id, -1)}><ArrowUp size={14} /> Up</button>
            <button disabled={last} onClick={() => onMove(step.id, 1)}><ArrowDown size={14} /> Down</button>
            {sure ? <span>Delete this and its notes? <button className="danger" onClick={() => onDelete(step.id)}>Delete</button><button onClick={() => setSure(false)}>Keep</button></span> : <button className="danger" onClick={() => setSure(true)}>Delete</button>}
          </div>
        </div>
      )}
    </li>
  )
}
