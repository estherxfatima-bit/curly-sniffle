import { useEffect, useRef, useState } from 'react'
import { ExternalLink, X } from 'lucide-react'
import { useWidgetLayout } from '../../hooks/useWidgetLayout'
import { isBoardLink, readBoard } from '../../lib/pinterest'

// One board, drawn by Pinterest inside a frame that can't touch the app.
function Board({ link }) {
  const box = useRef(null)
  const frame = useRef(null)
  const [width, setWidth] = useState(0)
  const [seen, setSeen] = useState({ state: 'loading', height: 320 })
  useEffect(() => { setWidth(Math.floor(box.current.clientWidth)) }, [])
  useEffect(() => {
    const hear = e => {
      if (e.source !== frame.current?.contentWindow || e.data?.from !== 'pinterest-board') return
      setSeen({ state: e.data.state, height: Math.min(900, Math.max(120, Number(e.data.height) || 0)) })
    }
    window.addEventListener('message', hear)
    return () => window.removeEventListener('message', hear)
  }, [])
  return (
    <div ref={box} className="pins-board">
      {seen.state === 'missing' && <p>Pinterest didn’t send this board. It only shows public boards, so check that it isn’t secret, or <a href={link} target="_blank" rel="noreferrer">open it on Pinterest</a>.</p>}
      {width > 0 && seen.state !== 'missing' && (
        <iframe ref={frame} title="Pinterest board" sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
          src={`/pinterest-board.html?width=${width}&board=${encodeURIComponent(link)}`} style={{ height: seen.height }} />
      )}
    </div>
  )
}

export default function PinterestBoards({ userId, strip }) {
  const { order, save } = useWidgetLayout(userId, 'pinterest')
  const [picked, setPicked] = useState(null)
  const [adding, setAdding] = useState(false)
  const [link, setLink] = useState('')
  const [problem, setProblem] = useState('')
  const boards = (order || []).filter(b => isBoardLink(b.id))
  const open = boards.find(b => b.id === picked) || boards[0]
  const asking = adding || (order !== undefined && !boards.length)

  async function add(e) {
    e.preventDefault()
    const { board, problem: wrong } = readBoard(link)
    if (wrong) return setProblem(wrong)
    if (await save([...boards.filter(b => b.id !== board.id), board])) { await save(boards); return setProblem('That didn’t save. Try again.') }
    setPicked(board.id); setLink(''); setProblem(''); setAdding(false)
  }
  async function remove() {
    setProblem(await save(boards.filter(b => b.id !== open.id)) ? 'That didn’t save. Reload and try again.' : '')
  }

  return (
    <section className={`card pins ${strip ? 'strip' : ''}`} onClick={e => e.stopPropagation()}>
      <div className="pins-head">
        <h3>Pinterest</h3>
        {boards.length > 1 && <div className="pins-names">{boards.map(b => <button key={b.id} aria-pressed={b.id === open.id} onClick={() => setPicked(b.id)}>{b.name}</button>)}</div>}
        {open && <span className="pins-tools">
          <a className="btn btn-xs btn-ghost" href={open.id} target="_blank" rel="noreferrer"><ExternalLink size={12} /> Open</a>
          <button className="btn btn-xs btn-ghost" onClick={() => { setAdding(!adding); setProblem('') }}>{adding ? 'Cancel' : 'Add a board'}</button>
          <button className="btn-icon" onClick={remove} aria-label={`Take ${open.name} off the dashboard`} title={`Take ${open.name} off the dashboard`}><X size={13} /></button>
        </span>}
      </div>
      {asking && (
        <form className="pins-add" onSubmit={add}>
          <input aria-label="Link to a Pinterest board" value={link} onChange={e => { setLink(e.target.value); setProblem('') }} placeholder="Paste a board link, like pinterest.com/you/board-name" />
          <button className="btn btn-career" disabled={!link.trim()}>Show this board</button>
          <small>The board has to be public. New pins show up here on their own.</small>
        </form>
      )}
      {problem && <p className="look-problem" role="alert">{problem}</p>}
      {open && <Board key={open.id} link={open.id} />}
    </section>
  )
}
