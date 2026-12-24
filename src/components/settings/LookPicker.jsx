import { useState } from 'react'
import { useLook } from '../../hooks/useLook'
import { LOOKS, printUrl } from '../../lib/looks'

function Sample({ look }) {
  const mask = look.print ? `url(${printUrl(look.print)}) center / 260px` : 'none'
  return (
    <span className="look-sample" style={{ background: look.light.page }}>
      <span style={{ background: look.panel, color: look.on }}>Hello</span>
      <span style={{ background: look.ground }}><i style={{ background: look.ink, WebkitMask: mask, mask }} /></span>
      <span style={{ background: look.light.card }}><b style={{ background: look.light.accent }} /></span>
      <span style={{ background: look.light.soft }} />
    </span>
  )
}

export default function LookPicker() {
  const { look, save } = useLook()
  const [problem, setProblem] = useState('')
  const pick = async id => setProblem(await save({ look: id }) ? "That didn't save. Try again." : '')
  return (
    <div className="look-picker">
      <p style={{ fontSize: 14, fontWeight: 500 }}>Look</p>
      <p style={{ fontSize: 12, color: 'var(--text-3)' }}>Only changes your own Life OS. Each one has a dark version too.</p>
      <div className="look-options">
        {LOOKS.map(l => (
          <button key={l.id} aria-pressed={look?.id === l.id} onClick={() => pick(l.id)}>
            <Sample look={l} /><strong>{l.name}</strong><small>{l.note}</small>
          </button>
        ))}
        <button aria-pressed={!look} onClick={() => pick(null)}>
          <span className="look-sample original"><span>Hello</span><span /><span><b /></span><span /></span>
          <strong>Original</strong><small>How it looked before</small>
        </button>
      </div>
      {problem && <p className="look-problem" role="alert">{problem}</p>}
    </div>
  )
}
