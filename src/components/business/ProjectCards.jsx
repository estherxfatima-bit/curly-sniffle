import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { PROJECT_STATUS, areaStyle } from '../../lib/business'
import ProjectProgress from './ProjectProgress'

const byEnd = (a, b) => ((a.due_date || '9999') < (b.due_date || '9999') ? -1 : 1)

export default function ProjectCards({ projects, items, areas, members, areaId, full, onNew, onTemplates }) {
  const [area, setArea] = useState('')
  const [showDone, setShowDone] = useState(false)
  const finished = projects.filter(p => p.status === 'done').length
  const list = projects.filter(p => (!area || p.area_id === area) && (!full || showDone || p.status !== 'done')).sort(byEnd)

  return (
    <section aria-label="Projects">
      <div className="flex items-center gap-2 wrap mb-3">
        <h3 style={{ marginRight: 'auto' }}>{full ? 'All projects' : 'Projects'}</h3>
        {full && (
          <select value={area} onChange={e => setArea(e.target.value)} aria-label="Area" style={{ width: 'auto', fontSize: 12, padding: '6px 8px' }}>
            <option value="">All areas</option>{areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        )}
        {full && finished > 0 && <button className="btn btn-sm btn-ghost" aria-pressed={showDone} onClick={() => setShowDone(v => !v)}>{showDone ? 'Hide' : 'Show'} finished ({finished})</button>}
        {full && <button className="btn btn-sm btn-ghost" onClick={() => onTemplates(areas.find(a => a.id === area) || areas[0])}>From a template</button>}
        <button className={`btn btn-sm ${full ? 'btn-business' : 'btn-ghost'}`} onClick={onNew}><Plus size={13} /> Project</button>
      </div>
      {list.length === 0 && <p className="card card-sm" style={{ fontSize: 13, fontStyle: 'italic' }}>No projects here yet. Use one for work with an end, such as a client job or a move.</p>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 290px), 1fr))', gap: 16 }}>
        {list.map(p => {
          const a = areas.find(x => x.id === p.area_id)
          const { color } = areaStyle(a)
          const status = PROJECT_STATUS[p.status]
          return (
            <Link key={p.id} to={`/business/projects?id=${p.id}`} className="card business-card" style={{ borderTop: `3px solid ${color}`, textDecoration: 'none', color: 'inherit', display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="flex items-start gap-2">
                <h4 style={{ flex: 1, minWidth: 0, color: 'var(--text)', fontSize: 15 }}>{p.name}</h4>
                <span className={`badge ${status.badge}`}>{status.label}</span>
              </div>
              {(!areaId || p.workflow_stage) && <p style={{ fontSize: 12, color, fontWeight: 600 }}>{[!areaId && a?.name, p.workflow_stage].filter(Boolean).join(' · ')}</p>}
              {p.brief && <p style={{ fontSize: 13, lineHeight: 1.45 }}>{p.brief}</p>}
              <div style={{ marginTop: 'auto' }}><ProjectProgress project={p} items={items} members={members} color={color} /></div>
            </Link>
          )
        })}
      </div>
    </section>
  )
}
