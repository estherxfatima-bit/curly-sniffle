import { Link } from 'react-router-dom'
import { ArrowLeft, Pencil, Plus, Pin, FileText, ExternalLink } from 'lucide-react'
import { PROJECT_STATUS, areaStyle, googleEmbed } from '../../lib/business'
import ProjectProgress from './ProjectProgress'

// Top of a project's own page: what it is, how far along, its docs and notes.
export default function ProjectHeader({ project, items, areas, members, onStep, onEdit, onEditItem, onAdd }) {
  const area = areas.find(a => a.id === project.area_id)
  const { color } = areaStyle(area)
  const status = PROJECT_STATUS[project.status]
  const chip = { fontSize: 12, color, textDecoration: 'none' }
  return (
    <section className="card mb-5" style={{ borderTop: `3px solid ${color}` }} aria-label="Project">
      <Link to="/business/projects" className="flex items-center gap-1 mb-3" style={{ fontSize: 12, color: 'var(--text-3)', textDecoration: 'none' }}><ArrowLeft size={12} /> All projects</Link>
      <div className="flex items-start gap-2 mb-2">
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 style={{ fontSize: '1.5rem' }}>{project.name}</h2>
          <p style={{ fontSize: 12, color, fontWeight: 600 }}>{area?.name}</p>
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
              ? <Link to={`/business/docs?id=${l.id}`} className="flex items-center gap-1" style={chip}><FileText size={11} /> {l.title}</Link>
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
