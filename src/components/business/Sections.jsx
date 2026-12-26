import { useState } from 'react'
import { Ellipsis, Plus } from 'lucide-react'

// Type a name and press Enter. It stays open, so several can go in one after another.
export function AddSection({ onAdd, className = '', label = 'Add section', once }) {
  const [open, setOpen] = useState(false), [name, setName] = useState(''), [busy, setBusy] = useState(false)
  async function add(stay) {
    if (!name.trim() || busy) return stay || setOpen(false)
    setBusy(true)
    const made = await onAdd(name.trim())
    setBusy(false)
    if (!made) return
    setName('')
    if (!stay || once) setOpen(false)
  }
  if (!open) return <button type="button" className={`section-add ${className}`} onClick={() => setOpen(true)}><Plus size={15} /> {label}</button>
  return <form className={`section-add open ${className}`} onSubmit={e => { e.preventDefault(); add(true) }}><input autoFocus aria-label="New section" placeholder="Name it, then press Enter" maxLength={80} value={name} onChange={e => setName(e.target.value)} onBlur={() => add(false)} onKeyDown={e => { if (e.key === 'Escape') { setName(''); setOpen(false) } }} /></form>
}

export function SectionName({ section, onRename, onClose }) {
  const [name, setName] = useState(section.name)
  const save = () => { const next = name.trim(); if (next && next !== section.name) onRename(section, next); onClose() }
  return <input className="section-name" autoFocus aria-label={`Rename ${section.name}`} maxLength={80} value={name} onFocus={e => e.target.select()} onChange={e => setName(e.target.value)} onBlur={save} onKeyDown={e => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') onClose() }} />
}

export const MoreButton = ({ name, open, onClick }) => <button type="button" className="btn-icon" style={{ padding: 3 }} aria-label={`Change ${name}`} aria-expanded={open} onClick={onClick}><Ellipsis size={16} /></button>

// What you can do to a section. It opens in place, under the heading.
export function SectionMenu({ section, back, on, words = ['Move up', 'Move down'], onRename, onRemove }) {
  const [sure, setSure] = useState(false)
  return (
    <div className="section-menu" role="group" aria-label={`Change ${section.name}`}>
      <button type="button" onClick={onRename}>Rename</button>
      {back && <button type="button" onClick={back}>{words[0]}</button>}
      {on && <button type="button" onClick={on}>{words[1]}</button>}
      {sure ? <button type="button" className="danger" onClick={onRemove}>Yes, delete it. Its tasks stay</button> : <button type="button" onClick={() => setSure(true)}>Delete</button>}
    </div>
  )
}
