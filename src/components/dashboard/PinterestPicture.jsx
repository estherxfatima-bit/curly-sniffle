import { useEffect, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { useWidgetLayout } from '../../hooks/useWidgetLayout'
import { isBoardLink, readBoard } from '../../lib/pinterest'

const SHAPES = [['tall', 'Tall'], ['square', 'Square'], ['wide', 'Wide'], ['strip', 'Strip'], ['circle', 'Circle'], ['arch', 'Arch']]
const SIZE = { min: 40, max: 100 }
const OFTEN = [[30, 'Every 30 seconds'], [300, 'Every 5 minutes'], [3600, 'Every hour']]

// The board plays inside a frame that can't touch the app.
function Pictures({ board }) {
  const frame = useRef(null)
  const [state, setState] = useState('loading')
  useEffect(() => {
    const hear = e => { if (e.source === frame.current?.contentWindow && e.data?.from === 'pinterest-board') setState(e.data.state) }
    window.addEventListener('message', hear)
    const wait = setTimeout(() => setState(s => s === 'loading' ? 'missing' : s), 20000)
    return () => { window.removeEventListener('message', hear); clearTimeout(wait) }
  }, [])
  if (state === 'missing') return <p className="pins-missing">Pinterest didn’t send this board. It only shows public boards with pins on them, so check that it isn’t secret, or <a href={board.id} target="_blank" rel="noreferrer">open it on Pinterest</a>.</p>
  return <iframe ref={frame} title={`Pictures from ${board.name}`} sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
    src={`/pinterest-board.html?every=${board.every || 30}&board=${encodeURIComponent(board.id)}`} />
}

// A picture from your own Pinterest board that keeps changing.
export default function PinterestPicture({ userId, id = 'pinterest', onAnother }) {
  const { order, save } = useWidgetLayout(userId, id)
  const [editing, setEditing] = useState(false)
  const [link, setLink] = useState('')
  const [problem, setProblem] = useState('')
  const [sizing, setSizing] = useState(null) // the size while the slider or corner moves
  const drag = useRef(null)
  const box = useRef(null)
  const board = order?.[0] && isBoardLink(order[0].id) ? order[0] : null
  const asking = order !== undefined && !board
  const size = sizing || board?.size || SIZE.max

  async function keep(next) {
    const failed = await save([next])
    if (failed) await save(board ? [board] : null)
    setProblem(failed ? 'That didn’t save. Try again.' : '')
    return !failed
  }
  const keepSize = () => { if (sizing && sizing !== board.size) keep({ ...board, size: sizing }); setSizing(null) }
  // The picture sits in the middle, so it grows on both sides as the corner moves.
  const corner = {
    onPointerDown: e => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); drag.current = { x: e.clientX, size } },
    onPointerMove: e => { if (drag.current) setSizing(Math.round(Math.min(SIZE.max, Math.max(SIZE.min, drag.current.size + (e.clientX - drag.current.x) * 200 / box.current.clientWidth)))) },
    onPointerUp: () => { drag.current = null; keepSize() },
    onPointerCancel: () => { drag.current = null; setSizing(null) },
  }
  async function linkBoard(e) {
    e.preventDefault()
    const { board: found, problem: wrong } = readBoard(link)
    if (wrong) return setProblem(wrong)
    if (await keep({ ...board, ...found, every: board?.every || 30 })) { setLink(''); setEditing(false) }
  }

  return (
    <section ref={box} className={`card pins ${board ? 'shaped' : ''}`} onClick={e => e.stopPropagation()}>
      {board && (
        <div className={`pins-picture ${board.shape || 'wide'} ${sizing ? 'moving' : ''}`} style={{ width: `${size}%` }}>
          <Pictures key={`${board.id}${board.every}`} board={board} />
          {editing && <i className="pins-corner" title="Drag to resize" aria-hidden="true" {...corner} />}
        </div>
      )}
      {board && editing && (
        <div className="pins-edit">
          <div className="pins-shapes" role="group" aria-label="Shape">{SHAPES.map(([id, label]) => <button key={id} aria-pressed={(board.shape || 'wide') === id} onClick={() => keep({ ...board, shape: id })}><i className={id} />{label}</button>)}</div>
          <label>Size<input type="range" min={SIZE.min} max={SIZE.max} step="5" value={size} onChange={e => setSizing(Number(e.target.value))} onPointerUp={keepSize} onKeyUp={keepSize} onBlur={keepSize} /></label>
          <label>New picture<select value={board.every || 30} onChange={e => keep({ ...board, every: Number(e.target.value) })}>{OFTEN.map(([s, t]) => <option key={s} value={s}>{t}</option>)}</select></label>
          <form onSubmit={linkBoard}><input aria-label="Link to a different Pinterest board" value={link} onChange={e => { setLink(e.target.value); setProblem('') }} placeholder="Link to a different board" /><button className="btn btn-sm btn-career" disabled={!link.trim()}>Link</button></form>
          {onAnother && <button className="pins-another" onClick={() => { setEditing(false); onAnother() }}><Plus size={15} /> Add another Pinterest widget</button>}
        </div>
      )}
      {asking && (
        <form className="pins-start" onSubmit={linkBoard}>
          <h3>Pinterest</h3>
          <p>Link one of your public boards and its pictures take turns here.</p>
          <input aria-label="Link to a Pinterest board" value={link} onChange={e => { setLink(e.target.value); setProblem('') }} placeholder="pinterest.com/you/board-name" />
          <button className="btn btn-sm btn-career" disabled={!link.trim()}>Link board</button>
        </form>
      )}
      {problem && <p className="look-problem" role="alert">{problem}</p>}
      {board && <div className="pins-foot"><a href={board.id} target="_blank" rel="noreferrer">{board.name} on Pinterest</a><button onClick={() => { setEditing(!editing); setProblem('') }}>{editing ? 'Done' : 'Change'}</button></div>}
    </section>
  )
}
