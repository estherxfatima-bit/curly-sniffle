import { useState } from 'react'
import { Plus } from 'lucide-react'
import { AddSection } from './Sections'
import { ProjectIcon } from './ProjectLook'
import { EVERYTHING } from '../../lib/businessLists'

export default function Lists({ lists, chosen, total, onChoose, onNew, onAddSection, area }) {
  const [showDone, setShowDone] = useState(false)
  const quiet = lists.filter(l => l.tasks.length && !l.open && l.key !== chosen)
  const shown = lists.filter(l => showDone || !quiet.includes(l))
  const row = (key, name, open, project) => <button key={key} aria-pressed={chosen === key} onClick={() => onChoose(key)}>{project && <ProjectIcon project={project} area={area} />}<span>{name}</span><small>{open}</small></button>
  const projects = shown.filter(l => l.project), rest = shown.filter(l => !l.project)
  return (
    <nav className="business-lists" aria-label="Lists">
      <header><h3>Projects</h3><button className="btn-icon" aria-label="New project" title="New project" onClick={onNew}><Plus size={14} /></button></header>
      {projects.map(l => row(l.key, l.name, l.open, l.project))}
      <h3>Sections</h3>
      {rest.map(l => row(l.key, l.name, l.open))}
      <AddSection once onAdd={onAddSection} />
      {quiet.length > 0 && <button className="business-lists-quiet" onClick={() => setShowDone(v => !v)}>{showDone ? 'Hide' : 'Show'} {quiet.length} finished</button>}
      <hr />
      {row(EVERYTHING, 'Everything', total)}
    </nav>
  )
}
