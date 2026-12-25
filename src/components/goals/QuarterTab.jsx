import { stalledDays } from '../../lib/constants'
import { figures, inQuarter, milestonesOf, progressOf } from '../../lib/goals'
import { useSave } from '../../hooks/useSave'
import Ring from '../ui/Ring'
import { Step, Tag } from './bits'

export default function QuarterTab({ at, all, catOf, onOpen, onAdd, tick }) {
  const list = inQuarter(all.goals, at), { run, note, busy } = useSave()
  if (!list.length) return <p className="wk-empty">No goals here. <button className="wk-link" onClick={onAdd}>Add one</button></p>
  return (
    <>{note}<div className="gl-cards">{list.map(g => {
      const p = progressOf(g, all), next = milestonesOf(g, all.milestones).filter(m => !m.complete).slice(0, 2), year = all.goals.find(x => x.id === g.parent_goal_id), still = stalledDays(g, p.pct)
      return (
        <article key={g.id} className="gl-card" data-find={g.id}>
          <div className="gl-lead"><div><Tag cat={catOf(g)} /><button type="button" className="gl-name" onClick={() => onOpen(g.id)}>{g.primary_goal}</button>{figures(g, all)[1] && <small>{figures(g, all)[1]}{g.tracking_type === 'metric' ? '' : ' milestones'}</small>}</div>{figures(g, all)[0] && <Ring pct={parseInt(figures(g, all)[0], 10)} cat={catOf(g)} size={84} />}</div>
          {next.map(m => <Step key={m.id} m={m} busy={busy} onTick={x => run(() => tick('milestones', x, g.id))} />)}
          {p.pct >= 100 && <p className="gl-done">Finished. Well done.</p>}
          {g.tracking_type !== 'metric' && !p.total && <p className="wk-quiet">No milestones yet. <button className="wk-link" onClick={() => onOpen(g.id)}>Add some</button></p>}
          {still != null && <p className="wk-quiet">Hasn’t moved in {Math.floor(still / 7)} weeks.{g.minimum_action ? ` Smallest step: ${g.minimum_action}` : ''}</p>}
          {(year || g.is_private) && <footer>{year && <span>For your year: {year.primary_goal}</span>}{g.is_private && <span>Only you see this</span>}</footer>}
        </article>
      )
    })}</div></>
  )
}
