import { Link } from 'react-router-dom'
import { ArrowLeft, Pencil, Plus, Pin, FileText, ExternalLink } from 'lucide-react'
import ProjectLook from './ProjectLook'
import { PROJECT_STATUS, googleEmbed, paths, projectColour } from '../../lib/business'
import ProjectProgress from './ProjectProgress'

// Top of a project's own page: what it is, how far along, its docs and notes.
export default function ProjectHeader({ project, items, areas, members, onStep, onEdit, onEditItem, onAdd, onLook }) {
  const area = areas.find(a => a.id === project.area_id)
  const color = projectColour(project, area)
  const status = PROJECT_STATUS[project.status]
  const chip = { fontSize: 13, color: 'var(--text)', textDecoration: 'none' }
  return (
    <section className="card mb-5" aria-label="Project">
      <Link to={paths.area(project.area_id, 'projects')} className="flex items-center gap-1 mb-3" style={{ fontSize: 12, color: 'var(--text-3)', textDecoration: 'none' }}><ArrowLeft size={12} /> All projects</Link>
      <div className="flex items-start gap-2 mb-2 wrap project-top">
        <ProjectLook project={project} area={area} size={38} onPick={onLook} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 style={{ fontSize: '1.5rem' }}>{project.name}</h2>
        </div>
        <span className={`badge ${status.badge}`}>{status.label}</span>
        <button className="btn-icon" onClick={onEdit} aria-label="Edit project"><Pencil size={13} /></button>
      </div>
      {project.brief && <p style={{ fontSize: 14, color: 'var(--text)', lineHeight: 1.5, marginBottom: 12 }}>{project.brief}</p>}
      {project.workflow.length > 0 && (
        <ol className="business-steps" aria-label="Steps">
          {project.workflow.map((s, i) => {
            const at = project.workflow.indexOf(project.workflow_stage)
            return <li key={s}><button aria-current={i === at ? 'step' : undefined} style={i <= at ? { borderTopColor: color, color: 'var(--text)', fontWeight: i === at ? 700 : 400 } : undefined} onClick={() => onStep(s)}>{s}</button></li>
          })}
        </ol>
      )}
      <ProjectProgress project={project} items={items} members={members} color={color} />
      {items.filter(i => i.kind === 'note').map(n => (
        <button key={n.id} onClick={() => onEditItem(n)} style={{ display: 'flex', gap: 8, width: '100%', textAlign: 'left', background: 'none', padding: '6px 0', fontSize: 13, color: 'var(--text-2)' }}>
          <Pin size={12} color={color} style={{ flexShrink: 0, marginTop: 4 }} /><span>{n.title}</span>
        </button>
      ))}
      <div className="flex items-center gap-2 wrap" style={{ marginTop: 12 }}>
        {items.filter(i => i.kind === 'link').map(l => (
          <span key={l.id} className="flex items-center" style={{ border: '1px solid var(--border)', borderRadius: 20, paddingLeft: 11 }}>
            {googleEmbed(l.url)
              ? <Link to={paths.doc(l)} className="flex items-center gap-1" style={chip}><FileText size={11} /> {l.title}</Link>
              : <a href={l.url} target="_blank" rel="noreferrer" className="flex items-center gap-1" style={chip}>{l.title} <ExternalLink size={10} /></a>}
            <button className="btn-icon" style={{ padding: 6 }} onClick={() => onEditItem(l)} aria-label={`Edit link ${l.title}`}><Pencil size={10} /></button>
          </span>
        ))}
        <button className="btn btn-xs btn-ghost" onClick={() => onAdd('link')}><Plus size={11} /> Doc or link</button>
        <button className="btn btn-xs btn-ghost" onClick={() => onAdd('note')}><Plus size={11} /> Note</button>
      </div>
    </section>
  )
}
