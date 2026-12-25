import { QS, amount, byRank, order, progressOf, quarterNow, spanOf } from '../../lib/goals'
import { useSave } from '../../hooks/useSave'
import { Pick } from '../money/bits'
import { Blocks, Tag } from './bits'

export default function YearTab({ year, all, catOf, onOpen, onAdd, change }) {
  const mine = all.goals.filter(g => g.year === year), tops = mine.filter(g => g.quarter === 'Year' && !mine.some(p => p.id === g.parent_goal_id)).sort(byRank), alone = mine.filter(g => g.quarter !== 'Year' && !mine.some(p => p.id === g.parent_goal_id)).sort((a, b) => a.quarter.localeCompare(b.quarter) || byRank(a, b))
  const now = order(quarterNow()), { run, note, busy } = useSave()
  return (
    <div className="gl-year">
      {note}
      {!tops.length && <p className="wk-empty">Nothing set for the whole of {year}. <button className="wk-link" onClick={() => onAdd({ quarter: 'Year' })}>Add a goal for the year</button></p>}
      {tops.map(g => (
        <article key={g.id} className="gl-card" data-find={g.id}>
          <div>
            <header><Tag cat={catOf(g)} />{g.is_private && <span>Only you see this</span>}</header>
            <button type="button" className="gl-name" onClick={() => onOpen(g.id)}>{g.primary_goal}</button>
            {g.success_metrics && <p className="wk-quiet">{g.success_metrics}</p>}
            {[...(g.tracking_type === 'metric' ? [g] : []), ...mine.filter(x => x.quarter === 'Year' && x.parent_goal_id === g.id)].map(x => <div className="gl-sub" key={x.id}><Blocks goal={x} all={all} cat={catOf(x)} />{x.id === g.id ? <p>{amount(x)}</p> : <button type="button" onClick={() => onOpen(x.id)}>{x.primary_goal}, {amount(x)}{x.is_private && !g.is_private ? '. Only you see this' : ''}</button>}</div>)}
          </div>
          <div className="gl-quarters">{QS.map(q => {
            const own = mine.filter(x => x.quarter === q && x.parent_goal_id === g.id), when = order({ year, q })
            return (
              <div key={q} className={own.length ? 'set' : ''}><b>{spanOf(q, true)}</b>
                {own.map(x => { const p = progressOf(x, all); return <button type="button" key={x.id} onClick={() => onOpen(x.id)}>{x.primary_goal}<small>{x.tracking_type === 'metric' ? amount(x) : p.total ? `${p.done} of ${p.total}` : 'No milestones yet'}</small></button> })}
                {!own.length && (when < now ? <span>Nothing set</span> : <button type="button" className="add" onClick={() => onAdd({ quarter: q, category: g.category, parent_goal_id: g.id })}>Add a goal</button>)}
              </div>
            )
          })}</div>
        </article>
      ))}
      {alone.length > 0 && <section><h2>Not part of a yearly goal</h2>{alone.map(g => <div className="mo-row" key={g.id}><button type="button" onClick={() => onOpen(g.id)}>{g.primary_goal}<small>{spanOf(g.quarter)}</small></button>{tops.length > 0 && <Pick label={`Yearly goal for ${g.primary_goal}`} value="" options={[['', busy ? 'Saving…' : 'Link it'], ...tops.map(t => [t.id, t.primary_goal])]} onChange={id => id && run(() => change('goals', g.id, { parent_goal_id: id }))} />}</div>)}</section>}
    </div>
  )
}
