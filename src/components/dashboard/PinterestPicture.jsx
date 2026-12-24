import { useEffect, useRef, useState } from 'react'
import { useWidgetLayout } from '../../hooks/useWidgetLayout'
import { isBoardLink, readBoard } from '../../lib/pinterest'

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
export default function PinterestPicture({ userId }) {
  const { order, save } = useWidgetLayout(userId, 'pinterest')
  const [editing, setEditing] = useState(false)
  const [link, setLink] = useState('')
  const [problem, setProblem] = useState('')
  const board = order?.[0] && isBoardLink(order[0].id) ? order[0] : null
  const asking = editing || (order !== undefined && !board)

  async function keep(next) {
    const failed = await save([next])
    if (failed) await save(board ? [board] : null)
    setProblem(failed ? 'That didn’t save. Try again.' : '')
    return !failed
  }
  async function linkBoard(e) {
    e.preventDefault()
    const { board: found, problem: wrong } = readBoard(link)
    if (wrong) return setProblem(wrong)
    if (await keep({ ...found, every: board?.every || 30 })) { setLink(''); setEditing(false) }
  }

  return (
    <section className="card pins" onClick={e => e.stopPropagation()}>
      {board && !asking && <Pictures key={`${board.id}${board.every}`} board={board} />}
      {asking && (
        <form onSubmit={linkBoard}>
          <h3>Pinterest</h3>
          <p>Link one of your public boards and its pictures take turns here.</p>
          <input aria-label="Link to a Pinterest board" value={link} onChange={e => { setLink(e.target.value); setProblem('') }} placeholder={board ? board.id.slice(12) : 'pinterest.com/you/board-name'} />
          <button className="btn btn-sm btn-career" disabled={!link.trim()}>Link board</button>
          {board && <label>Change picture<select value={board.every || 30} onChange={e => keep({ ...board, every: Number(e.target.value) })}>{OFTEN.map(([s, t]) => <option key={s} value={s}>{t}</option>)}</select></label>}
        </form>
      )}
      {problem && <p className="look-problem" role="alert">{problem}</p>}
      {board && <div className="pins-foot"><a href={board.id} target="_blank" rel="noreferrer">{board.name} on Pinterest</a><button onClick={() => { setEditing(!editing); setProblem('') }}>{editing ? 'Done' : 'Change'}</button></div>}
    </section>
  )
}
