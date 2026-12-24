import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { generateCurriculum } from '../../lib/learningClaude'
import { lengthOf } from '../../lib/learning'

// Asks the assistant for a plan. Nothing is added until you choose what to keep.
export default function PlanPanel({ track, resources, userId, onAdd, onClose }) {
  const [plan, setPlan] = useState(null)
  const [off, setOff] = useState(() => new Set())
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const asked = useRef(false)

  async function ask() {
    setProblem(''); setPlan(null)
    try {
      const p = await generateCurriculum({ track, resources, userId })
      if (!p.steps.length && !p.modules.length && !p.resources.length) throw new Error("The plan came back empty. Try again.")
      setPlan(p)
    } catch (e) { setProblem(e.message) }
  }
  useEffect(() => { if (!asked.current) { asked.current = true; ask() } })
  useEffect(() => {
    const key = e => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])

  const keep = (kind, list) => list.filter((_, i) => !off.has(kind + i))
  const flip = k => setOff(s => { const n = new Set(s); if (!n.delete(k)) n.add(k); return n })
  async function add() {
    setBusy(true); setProblem('')
    try { await onAdd({ steps: keep('s', plan.steps), modules: keep('m', plan.modules), resources: keep('r', plan.resources) }); onClose() } catch (e) { setProblem(e.message); setBusy(false) }
  }
  const item = ({ id, title, about, extra }) => <label className="learn-plan-item" key={id}><input type="checkbox" checked={!off.has(id)} onChange={() => flip(id)} /><span><b>{title}</b>{extra && <small>{extra}</small>}{about && <p>{about}</p>}</span></label>

  return createPortal(
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal learn-plan" role="dialog" aria-label="A plan for this">
        <div className="modal-header"><h2>A plan for {track.name}</h2><button className="btn-icon" onClick={onClose} aria-label="Close"><X size={17} /></button></div>
        {!plan && !problem && <p role="status">Working out a plan. This can take a minute.</p>}
        {problem && <p className="look-problem" role="alert">{problem} {!plan && <button className="learn-quiet" onClick={ask}>Try again</button>}</p>}
        {plan && <>
          {plan.approachNote && <p className="learn-about">{plan.approachNote}</p>}
          {plan.steps.map((s, i) => item({ id: 's' + i, title: s.title, about: s.description, extra: lengthOf(s.estimated_minutes) }))}
          {plan.modules.map((m, i) => item({ id: 'm' + i, title: m.title, about: m.lessons.map(l => l.title).join(', '), extra: `${m.lessons.length} lesson${m.lessons.length === 1 ? '' : 's'}` }))}
          {plan.resources.length > 0 && <h3>Worth reading or watching</h3>}
          {plan.resources.map((r, i) => item({ id: 'r' + i, title: r.title, about: r.why, extra: [r.type, r.platform].filter(Boolean).join(', ') }))}
          <div className="learn-form-foot"><button className="btn btn-learn" disabled={busy} onClick={add}>{busy ? 'Adding…' : 'Add what’s ticked'}</button><button className="btn btn-ghost" onClick={onClose}>Close</button></div>
        </>}
      </div>
    </div>, document.body)
}
