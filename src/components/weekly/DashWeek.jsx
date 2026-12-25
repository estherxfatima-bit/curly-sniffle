import { Link } from 'react-router-dom'
import '../../weekly.css'
import { useStored } from '../../hooks/useStored'
import { byPriority, categories, live, stateOf } from '../../lib/weekly'
import { High, Pill, Tick } from './bits'

const ORDER = ['', 'partly', 'not_done', 'done']

// The week's tasks as the Weekly page shows them, in a dashboard card.
export default function DashWeek({ tasks, userId, onToggle, only, none, limit = 8 }) {
  const mine = useStored(userId, 'weekly-page').value?.[0] || {}, cats = categories(mine.areas, tasks)
  const list = live(tasks).filter(only || (() => true)).sort((a, b) => ORDER.indexOf(stateOf(a)) - ORDER.indexOf(stateOf(b)) || byPriority(a, b))
  if (!list.length) return <p className="wk-dash-none">{none} <Link to="/weekly">Open Weekly</Link></p>
  return <>
    <div className="wk-dash">{list.slice(0, limit).map(t => (
      <div key={t.id} className={stateOf(t)}><Tick task={t} onTick={onToggle} /><p><span>{t.specific_task}</span>{stateOf(t) && t.notes && <small>{t.notes}</small>}</p>{!stateOf(t) && <High task={t} />}<Pill cat={cats.find(c => c.id === t.area) || cats[cats.length - 1]} colours={mine.colours !== false} /></div>
    ))}</div>
    <Link to="/weekly">{list.length > limit ? `${list.length - limit} more on Weekly` : 'Open Weekly'}</Link>
  </>
}
