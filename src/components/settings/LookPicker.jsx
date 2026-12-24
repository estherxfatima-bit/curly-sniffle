import { useState } from 'react'
import { useLook } from '../../hooks/useLook'
import { LOOKS } from '../../lib/looks'

export default function LookPicker() {
  const { look, save } = useLook()
  const [problem, setProblem] = useState('')
  const pick = async id => setProblem(await save({ look: id }) ? "That didn't save. Try again." : '')
  return (
    <div className="look-picker">
      <p style={{ fontSize: 14, fontWeight: 500 }}>Header colour</p>
      <p style={{ fontSize: 12, color: 'var(--text-3)' }}>The rest of the app is light beige. Only changes your own Life OS.</p>
      <div className="look-options">
        {LOOKS.map(l => (
          <button key={l.id} aria-pressed={look?.id === l.id} onClick={() => pick(l.id)}>
            <span style={{ background: l.panel }} />{l.name}
          </button>
        ))}
        <button aria-pressed={!look} onClick={() => pick(null)}><span className="original" />Original look</button>
      </div>
      {problem && <p className="look-problem" role="alert">{problem}</p>}
    </div>
  )
}
