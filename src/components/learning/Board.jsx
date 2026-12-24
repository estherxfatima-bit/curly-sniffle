import { useCallback, useEffect, useRef, useState } from 'react'
import { Eraser, ImagePlus, Maximize, Minus, PenLine, Plus, StickyNote, Trash2, Type } from 'lucide-react'
import { useStored } from '../../hooks/useStored'
import { uploadPicture } from '../../lib/pictures'

const PAPER = [['#e8d9b8', 'Sand'], ['#f0d98f', 'Butter'], ['#f0b48a', 'Apricot'], ['#edb9c3', 'Blush'], ['#bccaa4', 'Sage'], ['#b3d0e2', 'Sky']]
const INKS = [[null, 'Usual'], ['#b83d26', 'Brick'], ['#c91f63', 'Pink'], ['#5c6526', 'Olive'], ['#1d3fd1', 'Cobalt'], ['#5b3f8c', 'Plum'], ['#fdf6ea', 'Cream']]
const FONTS = [['plain', 'Plain'], ['serif', 'Serif'], ['hand', 'Handwritten'], ['poster', 'Poster'], ['type', 'Typewriter']]
const NIBS = [[3, 'Thin'], [7, 'Medium'], [16, 'Thick']]
const between = (n, a, b) => Math.min(b, Math.max(a, n))
const START = { x: 40, y: 76, k: 1 }

// A smooth line through the points of a drawing.
function lineOf(p) {
  if (p.length === 1) return `M${p[0][0]} ${p[0][1]}l.1 .1`
  let d = `M${p[0][0]} ${p[0][1]}`
  for (let i = 1; i < p.length - 1; i++) d += `Q${p[i][0]} ${p[i][1]} ${(p[i][0] + p[i + 1][0]) / 2} ${(p[i][1] + p[i + 1][1]) / 2}`
  return `${d}L${p.at(-1)[0]} ${p.at(-1)[1]}`
}
const inkOf = c => c || 'var(--text)'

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
  const [styling, setStyling] = useState(false)
  const [mode, setMode] = useState('move') // 'move', 'draw' or 'rub'
  const [pen, setPen] = useState({ ink: null, nib: 7 })
  const [stroke, setStroke] = useState(null)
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

  const placeOf = e => { const r = area.current.getBoundingClientRect(); return [Math.round((e.clientX - r.left - view.x) / view.k), Math.round((e.clientY - r.top - view.y) / view.k)] }
  function rubAt(e) {
    const id = document.elementsFromPoint(e.clientX, e.clientY).map(x => x.closest?.('[data-note]')?.dataset.note).find(i => now.current.notes.some(n => n.id === i && n.kind === 'ink'))
    if (id) remove(id)
  }
  function keepStroke(points) {
    const x = Math.min(...points.map(p => p[0])), y = Math.min(...points.map(p => p[1]))
    const w = Math.max(...points.map(p => p[0])) - x, h = Math.max(...points.map(p => p[1])) - y
    change(l => [...l, { id: crypto.randomUUID(), kind: 'ink', x, y, w: Math.max(w, 1), h: Math.max(h, 1), points: points.map(p => [p[0] - x, p[1] - y]), ink: pen.ink, nib: pen.nib }])
  }
  function pick(next) { document.activeElement?.blur?.(); setWriting(null); setChosen(null); setMode(m => m === next ? 'move' : next) }

  // One finger or the mouse moves a note, or the whole space. Two fingers zoom.
  function down(e) {
    if (e.button > 0 || e.target.closest('[data-tools]')) return
    const el = e.target.closest('[data-note]'), id = el?.dataset.note
    if (mode === 'move' && id && id === writing) return
    if (!id || mode !== 'move') { document.activeElement?.blur?.(); setWriting(null) }
    const h = hold.current
    h.points.set(e.pointerId, { x: e.clientX, y: e.clientY })
    area.current.setPointerCapture(e.pointerId)
    if (h.points.size === 2) {
      const [p, q] = [...h.points.values()]
      setStroke(null)
      h.act = { kind: 'pinch', d: Math.hypot(p.x - q.x, p.y - q.y), k: view.k, mid: [(p.x + q.x) / 2, (p.y + q.y) / 2] }
    } else if (mode === 'draw') {
      h.act = { kind: 'draw', points: [placeOf(e)] }
      setStroke(h.act.points)
    } else if (mode === 'rub') {
      h.act = { kind: 'rub' }
      rubAt(e)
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
      if (q) {
        const mid = [(p.x + q.x) / 2, (p.y + q.y) / 2], by = [mid[0] - a.mid[0], mid[1] - a.mid[1]]
        a.mid = mid
        setView(v => ({ ...v, x: v.x + by[0], y: v.y + by[1] }))
        zoomAt(() => a.k * Math.hypot(p.x - q.x, p.y - q.y) / a.d, mid[0] - r.left, mid[1] - r.top)
      }
      return
    }
    if (a.kind === 'draw') {
      const at = placeOf(e), last = a.points.at(-1)
      if (Math.hypot(at[0] - last[0], at[1] - last[1]) < 2.5 / view.k) return
      a.points = [...a.points, at]
      return setStroke(a.points)
    }
    if (a.kind === 'rub') return rubAt(e)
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
    if (a?.kind === 'draw') { setStroke(null); if (e.type !== 'pointercancel') keepStroke(a.points); return }
    if (a?.kind === 'rub') return
    if (!a || a.moved || a.kind === 'pinch' || e.type === 'pointercancel') { if (a?.id) setChosen(a.id); return }
    setChosen(a.id || null)
    if (a.kind === 'note' && !['picture', 'ink'].includes(a.from.kind)) setWriting(a.id)
  }
  function double(e) {
    if (mode !== 'move') return
    if (document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-note], [data-tools]')) return
    const r = area.current.getBoundingClientRect()
    put({}, { x: (e.clientX - r.left - view.x) / view.k, y: (e.clientY - r.top - view.y) / view.k })
  }
  function keys(e, n) {
    if (writing === n.id) return
    const by = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key]
    if (by) { e.preventDefault(); edit(n.id, { x: n.x + by[0], y: n.y + by[1] }) }
    else if (e.key === 'Enter' && !['picture', 'ink'].includes(n.kind)) { e.preventDefault(); setWriting(n.id) }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(n.id) }
  }
  async function toStep(n) {
    const [title, ...rest] = n.text.trim().split('\n')
    try { await onStep(title.slice(0, 200), rest.join('\n').trim()); setState('Added to your steps') } catch (e) { setState(e.message) }
  }
  const zoom = by => { const r = area.current.getBoundingClientRect(); zoomAt(k => k * by, r.width / 2, r.height / 2) }

  return (
    <div className={`board ${mode}`} ref={area} onPointerDown={down} onPointerMove={drag} onPointerUp={up} onPointerCancel={up} onDoubleClick={double} aria-label="Board">
      <div className="board-space" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
        {notes.map(n => (
          <div key={n.id} data-note={n.id} className={`board-note ${n.kind} font-${n.font || 'plain'} ${chosen === n.id ? 'chosen' : ''}`} style={{ left: n.x, top: n.y, width: n.w, height: n.kind === 'ink' ? n.h : undefined, background: n.kind === 'note' ? n.colour : undefined, color: n.kind === 'ink' ? inkOf(n.ink) : n.ink || undefined, '--size': n.size || 1 }}
            tabIndex={0} role="group" aria-label={n.kind === 'ink' ? 'Drawing' : n.kind === 'picture' ? 'Picture' : n.text || 'Empty note'} onFocus={() => mode === 'move' && setChosen(n.id)} onKeyDown={e => keys(e, n)}>
            {n.kind === 'ink' ? <svg width={n.w} height={n.h} aria-hidden="true"><path className="hit" d={lineOf(n.points)} strokeWidth={Math.max(n.nib, 24)} /><path d={lineOf(n.points)} strokeWidth={n.nib} /></svg>
              : n.kind === 'picture' ? <img src={n.url} alt="" draggable="false" />
              : <div className="board-text"><span>{`${n.text || (writing === n.id ? '' : 'Write something')} `}</span>
                {writing === n.id && <textarea autoFocus aria-label="Write here" value={n.text} onFocus={e => e.target.setSelectionRange(n.text.length, n.text.length)} onChange={e => edit(n.id, { text: e.target.value })} onBlur={() => setWriting(w => w === n.id ? null : w)} onKeyDown={e => { if (e.key === 'Escape') e.currentTarget.blur(); e.stopPropagation() }} />}</div>}
            {chosen === n.id && n.kind !== 'ink' && <i data-size className="board-size" />}
            {chosen === n.id && (
              <div className={`board-tools ${n.y * view.k + view.y < (styling ? 200 : 125) ? 'under' : ''}`} data-tools style={{ transform: `scale(${1 / view.k})` }}>
                {(styling || n.kind === 'ink') && n.kind !== 'picture' && <div role="group" aria-label={n.kind === 'ink' ? 'Line colour' : 'Text colour'}>{INKS.map(([c, name]) => <button key={name} className="paper" style={{ background: inkOf(c) }} aria-label={name} title={name} aria-pressed={(n.ink || null) === c} onPointerDown={e => e.preventDefault()} onClick={() => edit(n.id, { ink: c })} />)}
                  {n.kind !== 'ink' && <><button aria-label="Smaller text" title="Smaller" onPointerDown={e => e.preventDefault()} onClick={() => edit(n.id, { size: between((n.size || 1) / 1.2, .5, 4) })}><small>A</small></button><button aria-label="Bigger text" title="Bigger" onPointerDown={e => e.preventDefault()} onClick={() => edit(n.id, { size: between((n.size || 1) * 1.2, .5, 4) })}><big>A</big></button></>}</div>}
                {styling && !['picture', 'ink'].includes(n.kind) && <div role="group" aria-label="Font">{FONTS.map(([f, name]) => <button key={f} className={`face font-${f}`} aria-pressed={(n.font || 'plain') === f} onPointerDown={e => e.preventDefault()} onClick={() => edit(n.id, { font: f })}>{name}</button>)}</div>}
                <div>
                {!['picture', 'ink'].includes(n.kind) && <button aria-pressed={styling} onPointerDown={e => e.preventDefault()} onClick={() => setStyling(!styling)}><Type size={15} /> Text style</button>}
                {n.kind === 'note' && PAPER.map(([c, name]) => <button key={c} className="paper" style={{ background: c }} aria-label={name} title={name} aria-pressed={n.colour === c} onPointerDown={e => e.preventDefault()} onClick={() => edit(n.id, { colour: c })} />)}
                {onStep && !['picture', 'ink'].includes(n.kind) && n.text?.trim() && <button onPointerDown={e => e.preventDefault()} onClick={() => toStep(n)}>Make it a step</button>}
                <button aria-label="Delete" title="Delete" onPointerDown={e => e.preventDefault()} onClick={() => remove(n.id)}><Trash2 size={15} /></button>
                </div>
              </div>
            )}
          </div>
        ))}
        {stroke && <svg className="board-stroke" aria-hidden="true" style={{ color: inkOf(pen.ink) }}><path d={lineOf(stroke)} strokeWidth={pen.nib} /></svg>}
      </div>
      <div className="board-bar" data-tools>
        <button onClick={() => { setMode('move'); put({}) }}><StickyNote size={16} /> Note</button>
        <button onClick={() => { setMode('move'); put({ kind: 'text', w: 320 }) }}><Type size={16} /> Big words</button>
        <button onClick={() => file.current.click()}><ImagePlus size={16} /> Picture</button>
        <button aria-pressed={mode === 'draw'} onClick={() => pick('draw')}><PenLine size={16} /> Draw</button>
        <span className="board-zoom"><button aria-label="Zoom out" onClick={() => zoom(1 / 1.25)}><Minus size={15} /></button><button aria-label="Zoom in" onClick={() => zoom(1.25)}><Plus size={15} /></button><button aria-label="See everything" title="See everything" onClick={seeAll}><Maximize size={15} /></button></span>
      </div>
      {mode !== 'move' && (
        <div className="board-pen" data-tools role="group" aria-label="Pen">
          {INKS.map(([c, name]) => <button key={name} className="paper" style={{ background: inkOf(c) }} aria-label={name} title={name} aria-pressed={mode === 'draw' && pen.ink === c} onClick={() => { setPen({ ...pen, ink: c }); setMode('draw') }} />)}
          <span>{NIBS.map(([w, name]) => <button key={w} aria-label={name} title={name} aria-pressed={mode === 'draw' && pen.nib === w} onClick={() => { setPen({ ...pen, nib: w }); setMode('draw') }}><i style={{ width: w + 2, height: w + 2 }} /></button>)}</span>
          <button aria-pressed={mode === 'rub'} onClick={() => setMode(mode === 'rub' ? 'draw' : 'rub')}><Eraser size={16} /> Rub out</button>
          <button className="done" onClick={() => setMode('move')}>Done</button>
        </div>
      )}
      {!notes.length && !stroke && mode === 'move' && <p className="board-empty">Double-click anywhere and start writing. Drag things around until they make sense.</p>}
      <p className="board-state" data-tools role="status">{undo && !notes.some(n => n.id === undo.note.id) ? <>Deleted. <button onClick={() => { change(l => [...l.slice(0, undo.at), undo.note, ...l.slice(undo.at)]); setUndo(null) }}>Undo</button></> : state}</p>
      <input ref={file} type="file" accept="image/*" multiple hidden onChange={e => { const l = [...e.target.files]; e.target.value = ''; addPictures(l) }} />
    </div>
  )
}
