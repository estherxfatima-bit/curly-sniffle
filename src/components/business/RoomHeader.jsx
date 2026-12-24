import { useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { ArrowLeft, Pencil, Plus } from 'lucide-react'
import { areaStyle, paths } from '../../lib/business'
import AreaIcon from './AreaIcon'
import Face from './Face'
import Health from './Health'
import StatusForm from './StatusForm'

// Top of a business: which one you're in, and on its home page where it's at.
export default function RoomHeader({ space, area, areas, full, numbers, onAdd, onSaveStatus, onSaveNumbers }) {
  const [editing, setEditing] = useState(false)
  const who = space.members.find(m => m.user_id === area.updated_by)?.display_name
  return (
    <header className="business-head">
      <nav className="business-switch" aria-label="Businesses">
        <Link to="/business"><ArrowLeft size={13} /> Business</Link>
        {areas.map(a => <NavLink key={a.id} to={paths.area(a.id)} style={{ '--c': areaStyle(a).swatch }}><i />{a.name}</NavLink>)}
      </nav>
      <div className="business-title">
        <AreaIcon area={area} size={48} />
        <h1>{area.name}</h1>
        <Health area={area} />
        {space.members.length > 1
          ? <span className="business-faces" title={space.members.map(m => m.display_name).join(' and ')}>{space.members.map(m => <Face key={m.user_id} person={m} size={30} />)}</span>
          : <small>Only you can see this</small>}
        <button className="btn btn-sm btn-business" onClick={onAdd}><Plus size={14} /> Add</button>
      </div>
      {full && (
        <div className="business-where">
          <div>
            <p>{area.summary || 'No update yet. Press Update to say where this is at.'}</p>
            {area.focus && <p><strong>This week:</strong> {area.focus}</p>}
            <p className="business-updated"><button className="business-more" aria-expanded={editing} aria-label={`Update ${area.name} status`} onClick={() => setEditing(v => !v)}><Pencil size={12} /> Update</button>{who && <small>Last updated {format(parseISO(area.updated_at), 'd MMM')} by {who}</small>}</p>
          </div>
          {numbers.length > 0 && <dl className="business-figures">{numbers.map(n => <div key={n.id} title={n.source_id ? 'From the linked sheet' : `Updated ${format(parseISO(n.updated_at), 'd MMM')}`}><dd>{n.value}</dd><dt>{n.label}</dt></div>)}</dl>}
        </div>
      )}
      {editing && full && (
        <section className="card" style={{ marginTop: 14 }} aria-label="Update where this is at">
          <StatusForm area={area} numbers={numbers} onCancel={() => setEditing(false)} onSave={async (s, n) => { if (await onSaveStatus(area.id, s) && await onSaveNumbers(area.id, n)) setEditing(false) }} />
        </section>
      )}
    </header>
  )
}
