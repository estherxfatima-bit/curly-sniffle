import { Link } from 'react-router-dom'
import { areaStyle, byUrgency, dueState, isPressing, paths, pictureOf } from '../../lib/business'
import DueLabel from './DueLabel'
import Health from './Health'
import Scene from './Scene'

// The way in to each business. One picture each, and only the one thing that matters most.
export default function Doors({ areas, items }) {
  return (
    <div className="business-doors">
      {areas.map((a, i) => {
        const open = items.filter(t => t.area_id === a.id && t.kind === 'task' && !t.done).sort(byUrgency)
        const late = open.filter(t => dueState(t) === 'overdue').length, next = open.find(t => isPressing(t) && dueState(t) !== 'overdue') || open[0]
        const { color } = areaStyle(a)
        return (
          <Link key={a.id} to={paths.area(a.id)} className="business-door" style={{ '--c': color }}>
            <Scene name={pictureOf(a)} color={color} narrow={i > 0 && areas.length > 2} />
            <div className="business-door-body">
              <h2>{a.name}</h2>
              <Health value={a.health} />
              <p className="business-clamp">{a.summary || 'No update yet. Go in and say where this is at.'}</p>
              {next && <p className="business-door-next"><span>Next</span>{next.title}<small><DueLabel item={next} plain /></small></p>}
              <p className="business-door-count">{open.length} to do{late > 0 && <strong>, {late} overdue</strong>}</p>
            </div>
          </Link>
        )
      })}
    </div>
  )
}
