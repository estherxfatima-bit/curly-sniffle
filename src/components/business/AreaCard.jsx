import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { HEALTH, areaStyle, isPressing, byUrgency } from '../../lib/business'
import DueLabel from './DueLabel'

// Overview card: the short version, and the way in to that business.
export default function AreaCard({ area, items, numbers }) {
  const open = items.filter(i => i.kind === 'task' && !i.done).sort(byUrgency)
  const pressing = open.filter(i => isPressing(i)).length
  const health = HEALTH[area.health]
  const style = areaStyle(area)
  const next = open[0]

  return (
    <Link to={`/business/${area.id}`} className="card business-card" style={{ borderTop: `3px solid ${style.color}`, display: 'flex', flexDirection: 'column', gap: 12, textDecoration: 'none', color: 'inherit' }}>
      <div className="flex items-center gap-2">
        <h2 style={{ fontSize: '1.35rem', color: style.color, flex: 1 }}>{area.name}</h2>
        <span className={`badge ${health.badge}`}>{health.label}</span>
      </div>
      <p className="business-clamp" style={{ fontSize: 14, color: 'var(--text)', lineHeight: 1.5 }}>{area.summary || 'No update yet.'}</p>
      {numbers.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
          {numbers.slice(0, 3).map(n => (
            <div key={n.id}>
              <p style={{ fontFamily: 'var(--font-serif)', fontSize: 21, fontWeight: 700, color: 'var(--text)', lineHeight: 1.2 }}>{n.value}</p>
              <p style={{ fontSize: 11, color: 'var(--text-3)', lineHeight: 1.35 }}>{n.label}</p>
            </div>
          ))}
        </div>
      )}
      {next && (
        <p style={{ fontSize: 13, padding: '8px 12px', background: style.tint, borderRadius: 'var(--radius)' }}>
          <strong style={{ color: style.color }}>Next: </strong>{next.title} <span style={{ fontSize: 11 }}><DueLabel item={next} /></span>
        </p>
      )}
      <p className="flex items-center" style={{ marginTop: 'auto', fontSize: 12, color: 'var(--text-3)' }}>
        <span style={{ flex: 1 }}>{open.length} to do{pressing > 0 && <span style={{ color: 'var(--danger)', fontWeight: 600 }}> · {pressing} pressing</span>}</span>
        <span className="flex items-center" style={{ color: style.color, fontWeight: 600 }}>Open <ChevronRight size={13} /></span>
      </p>
    </Link>
  )
}
