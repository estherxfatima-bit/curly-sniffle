import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { PROJECT_STATUS, paths, projectColour } from '../../lib/business'
import { ProjectIcon } from './ProjectLook'
import ProjectProgress from './ProjectProgress'

const byEnd = (a, b) => ((a.due_date || '9999') < (b.due_date || '9999') ? -1 : 1)

export default function ProjectCards({ projects, items, area, members, onNew, onTemplates }) {
  const [showDone, setShowDone] = useState(false)
  const finished = projects.filter(p => p.status === 'done').length
  const list = projects.filter(p => showDone || p.status !== 'done').sort(byEnd)

  return (
    <section aria-label="Projects">
      <div className="flex items-center gap-2 wrap mb-3">
        <h3 style={{ marginRight: 'auto' }}>All projects</h3>
        {finished > 0 && <button className="btn btn-sm btn-ghost" aria-pressed={showDone} onClick={() => setShowDone(v => !v)}>{showDone ? 'Hide' : 'Show'} finished ({finished})</button>}
        <button className="btn btn-sm btn-ghost" onClick={() => onTemplates(area)}>From a template</button>
        <button className="btn btn-sm btn-business" onClick={onNew}><Plus size={13} /> Project</button>
      </div>
      {list.length === 0 && <p className="card card-sm" style={{ fontSize: 13, fontStyle: 'italic' }}>No projects here yet. Use one for work with an end, such as a client job or a move.</p>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 290px), 1fr))', gap: 16 }}>
        {list.map(p => {
          const status = PROJECT_STATUS[p.status], color = projectColour(p, area)
          return (
            <Link key={p.id} to={paths.project(p)} className="card business-card" style={{ textDecoration: 'none', color: 'inherit', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="flex items-start gap-2">
                <ProjectIcon project={p} area={area} size={28} />
                <h4 style={{ flex: 1, minWidth: 0, color: 'var(--text)', fontSize: 17 }}>{p.name}</h4>
                <span className={`badge ${status.badge}`}>{status.label}</span>
              </div>
              {p.workflow_stage && <p style={{ fontSize: 14, color: 'var(--text)', fontWeight: 600 }}>{p.workflow_stage}</p>}
              {p.brief && <p style={{ fontSize: 13, lineHeight: 1.45 }}>{p.brief}</p>}
              <div style={{ marginTop: 'auto' }}><ProjectProgress project={p} items={items} members={members} color={color} /></div>
            </Link>
          )
        })}
      </div>
    </section>
  )
}
