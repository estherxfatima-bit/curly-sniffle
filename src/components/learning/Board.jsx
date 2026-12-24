import { useCallback, useEffect, useRef, useState } from 'react'
import { ImagePlus, Maximize, Minus, Plus, StickyNote, Trash2, Type } from 'lucide-react'
import { useStored } from '../../hooks/useStored'
import { uploadPicture } from '../../lib/pictures'

const PAPER = [['#e8d9b8', 'Sand'], ['#f0d98f', 'Butter'], ['#f0b48a', 'Apricot'], ['#edb9c3', 'Blush'], ['#bccaa4', 'Sage'], ['#b3d0e2', 'Sky']]
const between = (n, a, b) => Math.min(b, Math.max(a, n))
const START = { x: 40, y: 76, k: 1 }

// An open space for one topic. Notes, big words and pictures go anywhere you like.
export default function Board({ userId, id, onStep }) {
  const { value, failed, save, load } = useStored(userId, `board:${id}`)
  if (failed) return <p className="look-problem" role="alert">The board didn't load. Refresh the page to try again. Nothing has been lost.</p>
  if (value === undefined) return <p>Loading…</p>
  return <Space key={id} first={value} save={save} load={load} userId={userId} onStep={onStep} />
}

function Space({ first, save, load, userId, onStep }) {
  const [notes, setNotes] = useState(first)
  const [view, setView] = useState(START)
  const [chosen, setChosen] = useState(null)
  const [writing, setWriting] = useState(null)
  const [state, setState] = useState('')
  const [undo, setUndo] = useState(null)
  const area = useRef(null), file = useRef(null)
  const flushRef = useRef(null)
  const now = useRef({ notes: first, saved: first, timer: null, busy: false })
  const hold = useRef({ points: new Map(), act: null })
  const look = useRef(START)
  useEffect(() => { look.current = view }, [view])

  // Saving: a moment after the last change, and whenever you leave.
  const flush = useCallback(async () => {
    const n = now.current
    clearTimeout(n.timer)
    if (n.busy || n.notes === n.saved) return
    n.busy = true
    const sending = n.notes
    setState('Saving…')
    try { await save(sending); n.saved = sending; setState('Saved') } catch { setState("Not saved. Keep this open, it'll try again."); n.timer = setTimeout(() => flushRef.current(), 5000) }
    n.busy = false
    if (n.saved === sending && n.notes !== sending) flushRef.current()
  }, [save])
  useEffect(() => { flushRef.current = flush }, [flush])
  const change = useCallback(fn => {
    const n = now.current
    n.notes = fn(n.notes)
    setNotes(n.notes)
    clearTimeout(n.timer)
    n.timer = setTimeout(() => flushRef.current(), 700)
  }, [])
  const edit = useCallback((id, patch) => change(l => l.map(x => x.id === id ? { ...x, ...patch } : x)), [change])
  useEffect(() => {
    // Coming back to the tab picks up anything added on another device.
    const seen = async () => {
      if (document.visibilityState === 'hidden') return flushRef.current()
      const n = now.current
      if (n.notes !== n.saved || n.busy) return
      const h = await load()
      if (!h.failed && n.notes === n.saved && !n.busy) { n.notes = n.saved = h.value; setNotes(h.value) }
    }
    document.addEventListener('visibilitychange', seen)
    return () => { document.removeEventListener('visibilitychange', seen); flushRef.current() }
  }, [load])

  const zoomAt = useCallback((k2, px, py) => setView(v => { const k = between(k2(v.k), .25, 2.5); return { k, x: px - (px - v.x) * k / v.k, y: py - (py - v.y) * k / v.k } }), [])
  useEffect(() => {
    const el = area.current
    const wheel = e => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      if (e.ctrlKey || e.metaKey) zoomAt(k => k * Math.exp(-e.deltaY / 220), e.clientX - r.left, e.clientY - r.top)
      else setView(v => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [zoomAt])

  const middle = () => { const r = area.current.getBoundingClientRect(), v = look.current; return { x: (r.width / 2 - v.x) / v.k, y: (r.height / 2 - v.y) / v.k } }
  const put = useCallback((note, at) => {
    const spot = at || middle(), w = note.w || 220, step = at ? 0 : (now.current.notes.length % 6) * 26
    const made = { id: crypto.randomUUID(), kind: 'note', text: '', colour: PAPER[0][0], ...note, w, x: Math.round(spot.x - (at ? 0 : w / 2) + step), y: Math.round(spot.y - (at ? 0 : 60) + step) }
    change(l => [...l, made]); setChosen(made.id)
    if (made.kind !== 'picture') setWriting(made.id)
  }, [change])
  const addPictures = useCallback(async list => {
    for (const f of list) {
      setState('Adding picture…')
      try { const { url } = await uploadPicture(userId, f, 'boards', 1400); put({ kind: 'picture', url, w: 280 }) } catch (e) { setState(e.message) }
    }
  }, [put, userId])
  useEffect(() => {
    const paste = e => {
      const pics = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith('image/'))
      if (pics.length) { e.preventDefault(); addPictures(pics) }
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  }, [addPictures])

  function remove(id) {
    const at = now.current.notes.findIndex(n => n.id === id)
    setUndo({ note: now.current.notes[at], at }); setChosen(null); setWriting(null)
    change(l => l.filter(n => n.id !== id))
  }
  function seeAll() {
    const l = now.current.notes, r = area.current.getBoundingClientRect()
    if (!l.length) return setView(START)
    const boxes = l.map(n => { const el = area.current.querySelector(`[data-note="${n.id}"]`); return [n.x, n.y, n.x + n.w, n.y + (el?.offsetHeight || 120)] })
    const [a, b, c, d] = [Math.min(...boxes.map(x => x[0])), Math.min(...boxes.map(x => x[1])), Math.max(...boxes.map(x => x[2])), Math.max(...boxes.map(x => x[3]))]
    const k = between(Math.min((r.width - 80) / (c - a), (r.height - 130) / (d - b)), .25, 1)
    setView({ k, x: (r.width - (c - a) * k) / 2 - a * k, y: 70 + (r.height - 90 - (d - b) * k) / 2 - b * k })
  }

  // One finger or the mouse moves a note, or the whole space. Two fingers zoom.
  function down(e) {
    if (e.button > 0 || e.target.closest('[data-tools]')) return
    const el = e.target.closest('[data-note]'), id = el?.dataset.note
    if (id && id === writing) return
    if (!id) { document.activeElement?.blur?.(); setWriting(null) }
    const h = hold.current
    h.points.set(e.pointerId, { x: e.clientX, y: e.clientY })
    area.current.setPointerCapture(e.pointerId)
    if (h.points.size === 2) {
      const [p, q] = [...h.points.values()]
      h.act = { kind: 'pinch', d: Math.hypot(p.x - q.x, p.y - q.y), k: view.k }
    } else {
      const note = id && notes.find(n => n.id === id)
      h.act = { kind: e.target.closest('[data-size]') ? 'size' : note ? 'note' : 'space', id, x: e.clientX, y: e.clientY, from: note ? { ...note } : { ...view }, moved: false }
    }
  }
  function drag(e) {
    const h = hold.current, a = h.act
    if (!a || !h.points.has(e.pointerId)) return
    h.points.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (a.kind === 'pinch') {
      const [p, q] = [...h.points.values()], r = area.current.getBoundingClientRect()
      if (q) zoomAt(() => a.k * Math.hypot(p.x - q.x, p.y - q.y) / a.d, (p.x + q.x) / 2 - r.left, (p.y + q.y) / 2 - r.top)
      return
    }
    const dx = e.clientX - a.x, dy = e.clientY - a.y
    if (!a.moved && Math.hypot(dx, dy) < 5) return
    a.moved = true
    if (a.kind === 'space') setView(v => ({ ...v, x: a.from.x + dx, y: a.from.y + dy }))
    else if (a.kind === 'size') edit(a.id, { w: Math.round(between(a.from.w + dx / view.k, 110, 900)) })
    else edit(a.id, { x: Math.round(a.from.x + dx / view.k), y: Math.round(a.from.y + dy / view.k) })
  }
  function up(e) {
    const h = hold.current, a = h.act
    h.points.delete(e.pointerId)
    h.act = null
    if (!a || a.moved || a.kind === 'pinch' || e.type === 'pointercancel') { if (a?.id) setChosen(a.id); return }
    setChosen(a.id || null)
    if (a.kind === 'note' && a.from.kind !== 'picture') setWriting(a.id)
  }
  function double(e) {
    if (document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-note], [data-tools]')) return
    const r = area.current.getBoundingClientRect()
    put({}, { x: (e.clientX - r.left - view.x) / view.k, y: (e.clientY - r.top - view.y) / view.k })
  }
  function keys(e, n) {
    if (writing === n.id) return
    const by = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key]
    if (by) { e.preventDefault(); edit(n.id, { x: n.x + by[0], y: n.y + by[1] }) }
    else if (e.key === 'Enter' && n.kind !== 'picture') { e.preventDefault(); setWriting(n.id) }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(n.id) }
  }
  async function toStep(n) {
    const [title, ...rest] = n.text.trim().split('\n')
    try { await onStep(title.slice(0, 200), rest.join('\n').trim()); setState('Added to your steps') } catch (e) { setState(e.message) }
  }
  const zoom = by => { const r = area.current.getBoundingClientRect(); zoomAt(k => k * by, r.width / 2, r.height / 2) }

  return (
    <div className="board" ref={area} onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={up} onDoubleClick={double} aria-label="Board">
      <div className="board-space" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
        {notes.map(n => (
          <div key={n.id} data-note={n.id} className={`board-note ${n.kind} ${chosen === n.id ? 'chosen' : ''}`} style={{ left: n.x, top: n.y, width: n.w, background: n.kind === 'note' ? n.colour : undefined }}
            tabIndex={0} role="group" aria-label={n.kind === 'picture' ? 'Picture' : n.text || 'Empty note'} onFocus={() => setChosen(n.id)} onKeyDown={e => keys(e, n)}>
            {n.kind === 'picture' ? <img src={n.url} alt="" draggable="false" />
              : <div className="board-text"><span>{`${n.text || (writing === n.id ? '' : 'Write something')} `}</span>
                {writing === n.id && <textarea autoFocus aria-label="Write here" value={n.text} onFocus={e => e.target.setSelectionRange(n.text.length, n.text.length)} onChange={e => edit(n.id, { text: e.target.value })} onBlur={() => setWriting(w => w === n.id ? null : w)} onKeyDown={e => { if (e.key === 'Escape') e.currentTarget.blur(); e.stopPropagation() }} />}</div>}
            {chosen === n.id && <i data-size className="board-size" />}
            {chosen === n.id && (
              <div className="board-tools" data-tools style={{ transform: `scale(${1 / view.k})` }}>
                {n.kind === 'note' && PAPER.map(([c, name]) => <button key={c} className="paper" style={{ background: c }} aria-label={name} title={name} aria-pressed={n.colour === c} onPointerDown={e => e.preventDefault()} onClick={() => edit(n.id, { colour: c })} />)}
                {onStep && n.kind !== 'picture' && n.text?.trim() && <button onPointerDown={e => e.preventDefault()} onClick={() => toStep(n)}>Make it a step</button>}
                <button aria-label="Delete" title="Delete" onPointerDown={e => e.preventDefault()} onClick={() => remove(n.id)}><Trash2 size={15} /></button>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="board-bar" data-tools>
        <button onClick={() => put({})}><StickyNote size={16} /> Note</button>
        <button onClick={() => put({ kind: 'text', w: 320 })}><Type size={16} /> Big words</button>
        <button onClick={() => file.current.click()}><ImagePlus size={16} /> Picture</button>
        <span className="board-zoom"><button aria-label="Zoom out" onClick={() => zoom(1 / 1.25)}><Minus size={15} /></button><button aria-label="Zoom in" onClick={() => zoom(1.25)}><Plus size={15} /></button><button aria-label="See everything" title="See everything" onClick={seeAll}><Maximize size={15} /></button></span>
      </div>
      {!notes.length && <p className="board-empty">Double-click anywhere and start writing. Drag things around until they make sense.</p>}
      <p className="board-state" data-tools role="status">{undo && !notes.some(n => n.id === undo.note.id) ? <>Deleted. <button onClick={() => { change(l => [...l.slice(0, undo.at), undo.note, ...l.slice(undo.at)]); setUndo(null) }}>Undo</button></> : state}</p>
      <input ref={file} type="file" accept="image/*" multiple hidden onChange={e => { const l = [...e.target.files]; e.target.value = ''; addPictures(l) }} />
    </div>
  )
}
