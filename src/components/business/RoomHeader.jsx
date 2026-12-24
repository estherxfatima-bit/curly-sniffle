import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { ArrowLeft, Pencil, Plus } from 'lucide-react'
import { areaStyle, paths, pictureOf } from '../../lib/business'
import Health from './Health'
import Scene from './Scene'
import StatusForm from './StatusForm'

// Top of a business: which one you're in, and on its home page where it's at.
export default function RoomHeader({ space, area, areas, full, numbers, onAdd, onSaveStatus, onSaveNumbers }) {
  const [editing, setEditing] = useState(false)
  const { color } = areaStyle(area)
  const who = space.members.find(m => m.user_id === area.updated_by)?.display_name
  return (
    <header className="mb-4">
      <nav className="business-switch" aria-label="Businesses">
        <Link to="/business"><ArrowLeft size={13} /> {space.name}</Link>
        {areas.map(a => <NavLink key={a.id} to={paths.area(a.id)} style={{ '--c': areaStyle(a).swatch }}><i />{a.name}</NavLink>)}
      </nav>
      <div className={`business-front ${full ? 'full' : ''}`} style={{ '--c': color }}>
        <div className="business-front-text">
          <div className="flex items-center gap-3 wrap"><h1>{area.name}</h1>{full && <Health value={area.health} />}</div>
          {full && <>
            <p>{area.summary || 'No update yet. Press Update to say where this is at.'}</p>
            {area.focus && <p className="business-focus"><strong>This week:</strong> {area.focus}</p>}
          </>}
          <div className="flex items-center gap-2 wrap" style={{ marginTop: full ? 16 : 10 }}>
            <button className="btn btn-business btn-sm" onClick={onAdd}><Plus size={14} /> Add</button>
            {full && <button className="btn btn-ghost btn-sm" aria-expanded={editing} aria-label={`Update ${area.name} status`} onClick={() => setEditing(v => !v)}><Pencil size={12} /> Update</button>}
            {full && who && <small>Updated {format(parseISO(area.updated_at), 'd MMM')} by {who}</small>}
          </div>
        </div>
        <Scene name={pictureOf(area)} color={color} grounded />
        {full && numbers.length > 0 && (
          <dl className="business-figures">{numbers.map(n => <div key={n.id} title={n.source_id ? 'From the linked sheet' : `Updated ${format(parseISO(n.updated_at), 'd MMM')}`}><dd>{n.value}</dd><dt>{n.label}</dt></div>)}</dl>
        )}
      </div>
      {editing && full && (
        <section className="card" style={{ marginTop: 14 }} aria-label="Update where this is at">
          <StatusForm area={area} numbers={numbers} onCancel={() => setEditing(false)} onSave={async (s, n) => { if (await onSaveStatus(area.id, s) && await onSaveNumbers(area.id, n)) setEditing(false) }} />
        </section>
      )}
    </header>
  )
}
