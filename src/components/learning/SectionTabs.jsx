import { useState } from 'react'
import { ArrowLeft, ArrowRight, MoreHorizontal, Plus } from 'lucide-react'
import { useStored } from '../../hooks/useStored'
import { table, write } from '../../lib/learning'

const COLOURS = [['#b9a3dc', 'Lilac'], ['#f0a47c', 'Papaya'], ['#b5bd83', 'Olive'], ['#eba9bb', 'Pink'], ['#9fb6e6', 'Blue'], ['#e6c86e', 'Butter'], ['#d3b48c', 'Biscuit']]

// The tabs along the top of a notebook: one for each section, then the board.
export default function SectionTabs({ track, userId, modules, setModules, current, onBoard, onPick, onOpenBoard, onProblem }) {
  const kept = useStored(userId, `sections:${track.id}`)
  const [adding, setAdding] = useState(null)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [sure, setSure] = useState(false)
  const colourOf = id => kept.value?.find(k => k.id === (id || 'general'))?.colour || COLOURS[(id ? modules.findIndex(m => m.id === id) + 1 : 0) % COLOURS.length][0]
  const here = modules.find(m => m.id === current)
  const at = modules.indexOf(here)
  const tryTo = async fn => { try { await fn(); onProblem('') } catch (e) { onProblem(e.message) } }
  const shut = () => { setEditing(false); setSure(false) }
  const pick = id => { shut(); onPick(id) }

  function add(e) {
    e.preventDefault()
    const title = adding.trim()
    if (title) tryTo(async () => {
      const m = await write(table('modules').insert({ track_id: track.id, title, sort_order: Math.max(-1, ...modules.map(x => x.sort_order)) + 1 }).select().single())
      setModules(l => [...l, m]); setAdding(null); onPick(m.id)
    })
  }
  const rename = () => {
    const title = name.trim()
    if (!title) return setName(here.title)
    if (title !== here.title) tryTo(async () => { await write(table('modules').update({ title }).eq('id', here.id)); setModules(l => l.map(m => m.id === here.id ? { ...m, title } : m)) })
  }
  const move = by => tryTo(async () => {
    const next = modules.filter(m => m !== here)
    next.splice(at + by, 0, here)
    const placed = next.map((m, i) => ({ ...m, sort_order: i }))
    // Colours that follow a tab's place are pinned first, so a tab keeps its colour when it moves.
    if (kept.value) await kept.save([...kept.value.filter(k => !modules.some(m => m.id === k.id)), ...modules.map(m => ({ id: m.id, colour: colourOf(m.id) }))])
    await Promise.all(placed.map(m => write(table('modules').update({ sort_order: m.sort_order }).eq('id', m.id))))
    setModules(() => placed)
  })
  const paint = colour => tryTo(async () => {
    if (!kept.value) throw new Error("The tab colours haven't loaded. Refresh the page and try again.")
    const id = current || 'general'
    await kept.save([...kept.value.filter(k => k.id !== id), { id, colour }])
  })
  const remove = () => tryTo(async () => { await write(table('modules').delete().eq('id', here.id)); setModules(l => l.filter(m => m.id !== here.id)); pick(null) })

  const tab = (id, title) => {
    const on = !onBoard && current === id
    return (
      <span key={id || 'general'} className={`note-tab ${on ? 'on' : ''}`} style={{ '--tab': colourOf(id) }}>
        <button role="tab" aria-selected={on} onClick={() => pick(id)}>{title}</button>
        {on && <button className="note-tab-more" aria-label={`Change the ${title} tab`} title="Change this tab" aria-expanded={editing} onClick={() => { setName(title); setSure(false); setEditing(v => !v) }}><MoreHorizontal size={16} /></button>}
      </span>
    )
  }
  return (
    <div className="note-top" style={{ '--tab': onBoard ? 'var(--text)' : colourOf(current) }}>
      <div className="note-tabs" role="tablist">
        {tab(null, 'General')}
        {modules.map(m => tab(m.id, m.title))}
        {adding === null
          ? <button className="note-tab-add" onClick={() => setAdding('')}><Plus size={15} /> Section</button>
          : <form className="note-tab-new" onSubmit={add}><input autoFocus aria-label="Section name" placeholder="Section name" value={adding} onChange={e => setAdding(e.target.value)} onKeyDown={e => e.key === 'Escape' && setAdding(null)} onBlur={() => !adding.trim() && setAdding(null)} /><button className="btn btn-sm btn-learn" disabled={!adding.trim()}>Add</button></form>}
        <span className={`note-tab to-board ${onBoard ? 'on' : ''}`} style={{ '--tab': 'var(--card-bg)' }}><button role="tab" aria-selected={onBoard} onClick={() => { shut(); onOpenBoard() }}>Board</button></span>
      </div>
      {editing && !onBoard && (
        <div className="note-tab-edit">
          {here && <input aria-label="Section name" value={name} onChange={e => setName(e.target.value)} onBlur={rename} onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()} />}
          <div role="group" aria-label="Tab colour">{COLOURS.map(([c, label]) => <button key={c} aria-label={label} title={label} aria-pressed={colourOf(current) === c} style={{ background: c }} onClick={() => paint(c)} />)}</div>
          {here && <>
            <button className="learn-chip" disabled={at === 0} onClick={() => move(-1)}><ArrowLeft size={14} /> Move left</button>
            <button className="learn-chip" disabled={at === modules.length - 1} onClick={() => move(1)}>Move right <ArrowRight size={14} /></button>
            {sure ? <span>Its entries will move to General. <button className="danger" onClick={remove}>Delete section</button> <button onClick={() => setSure(false)}>Keep</button></span> : <button className="danger" onClick={() => setSure(true)}>Delete</button>}
          </>}
          <button className="btn btn-sm btn-ghost" onClick={shut}>Done</button>
        </div>
      )}
    </div>
  )
}
