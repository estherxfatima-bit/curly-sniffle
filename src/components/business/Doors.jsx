import { Link } from 'react-router-dom'
import { byUrgency, dueState, isPressing, paths, statusOf } from '../../lib/business'
import Cover from './Cover'
import DueLabel from './DueLabel'
import Health from './Health'

// The way in to each business, grouped by who's in it. What's running gets a
// title card; what's in the background or still an idea gets a quiet line.
export default function Doors({ groups, items, onSpace }) {
  return groups.map(({ space, name, areas }) => {
    const running = areas.filter(a => statusOf(a) === 'active'), later = areas.filter(a => statusOf(a) !== 'active')
    return (
      <section key={space.id} className="business-family" aria-label={name}>
        <header>
          <h2>{name}</h2>
          {groups.length > 1 && <p>{space.members.length > 1 ? `${space.name}. You both see and change everything here.` : 'Private. Nobody else can see these.'}</p>}
          <Link to="/business/settings" className="business-more" onClick={() => onSpace(space.id)}>Add a business</Link>
        </header>
        {running.length > 0 && <div className={`business-doors ${running.length > 1 ? 'many' : ''}`}>{running.map((a, i) => <Door key={a.id} area={a} members={space.members} items={items} big={i === 0 && running.length > 2} />)}</div>}
        {later.map(a => (
          <Link key={a.id} to={paths.area(a.id)} className="business-later">
            <Cover area={a} /><strong>{a.name}</strong><span>{a.summary}</span><Health area={a} />
          </Link>
        ))}
      </section>
    )
  })
}

function Door({ area, items, members, big }) {
  const open = items.filter(t => t.area_id === area.id && t.kind === 'task' && !t.done).sort(byUrgency)
  const late = open.filter(t => dueState(t) === 'overdue').length, next = open.find(t => isPressing(t) && dueState(t) !== 'overdue') || open[0]
  return (
    <Link to={paths.area(area.id)} className={`business-door ${big ? 'big' : ''}`}>
      <Cover area={area}><h3>{area.name}</h3></Cover>
      <div className="business-door-body">
        <Health area={area} />
        <p className="business-clamp">{area.summary || 'No update yet. Go in and say where this is at.'}</p>
        {next && <p className="business-door-next"><strong>Next:</strong> {next.title} <small><DueLabel item={next} plain /></small></p>}
        <p className="business-door-count">{open.length ? `${open.length} to do` : 'Nothing to do yet'}{late > 0 && <b>, {late} overdue</b>}</p>
        {members.length > 1 && open.length > 0 && <p className="business-door-who">{[...members.map(m => [m.display_name, open.filter(t => t.owner_id === m.user_id).length]), ['nobody', open.filter(t => !t.owner_id).length]].map(([name, n]) => `${name} ${n}`).join(', ')}</p>}
      </div>
    </Link>
  )
}
