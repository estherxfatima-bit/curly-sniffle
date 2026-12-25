import { QS, byRank, figures, inQuarter, order, quarterNow, spanOf, together } from '../../lib/goals'
import { colourVars } from '../../lib/weekly'
import { useSave } from '../../hooks/useSave'
import { Pick } from '../money/bits'
import { Blocks, Figures, Tag } from './bits'

// A year that was only planned quarter by quarter.
function Quarters({ year, all, catOf, onOpen, onAdd, go }) {
  const now = order(quarterNow())
  return (
    <div className="gl-cards">{QS.map(q => {
      const at = { year, q }, own = inQuarter(all.goals, at), sum = together(own, all)
      return (
        <article key={q} className="gl-card gl-quarter">
          <header><button type="button" className="gl-name" onClick={() => go(at)}>{spanOf(q)}</button>{sum.total > 0 && <span className="gl-fig"><span>{sum.done} of {sum.total}</span><b>{sum.pct}%</b></span>}</header>
          {sum.total > 0 && <div className="gl-blocks plain" aria-hidden="true"><i><b style={{ width: `${sum.pct}%` }} /></i></div>}
          {own.map(g => <button type="button" key={g.id} data-find={g.id} onClick={() => onOpen(g.id)}><i style={colourVars(catOf(g).colour)} title={catOf(g).name} /><span>{g.primary_goal}</span><b>{figures(g, all)[0]}</b></button>)}
          {!own.length && <p className="wk-quiet">{order(at) < now ? 'Nothing set.' : <button className="wk-link" onClick={() => onAdd({ quarter: q })}>Add a goal</button>}</p>}
        </article>
      )
    })}</div>
  )
}

export default function YearTab({ year, all, catOf, onOpen, onAdd, change, go }) {
  const mine = all.goals.filter(g => g.year === year), tops = mine.filter(g => g.quarter === 'Year' && !mine.some(p => p.id === g.parent_goal_id)).sort(byRank), alone = mine.filter(g => g.quarter !== 'Year' && !mine.some(p => p.id === g.parent_goal_id)).sort((a, b) => a.quarter.localeCompare(b.quarter) || byRank(a, b))
  const now = order(quarterNow()), { run, note, busy } = useSave()
  if (!tops.length && alone.length) return <Quarters year={year} all={all} catOf={catOf} onOpen={onOpen} onAdd={onAdd} go={go} />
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
            {[...(g.tracking_type === 'metric' ? [g] : []), ...mine.filter(x => x.quarter === 'Year' && x.parent_goal_id === g.id)].map(x => <div className="gl-sub" key={x.id}><Blocks goal={x} all={all} cat={catOf(x)} />{x.id === g.id ? <p><Figures goal={x} all={all} /></p> : <button type="button" onClick={() => onOpen(x.id)}>{x.primary_goal}{x.is_private && !g.is_private ? '. Only you see this' : ''}<Figures goal={x} all={all} /></button>}</div>)}
          </div>
          <div className="gl-quarters">{QS.map(q => {
            const own = mine.filter(x => x.quarter === q && x.parent_goal_id === g.id), when = order({ year, q })
            return (
              <div key={q} className={own.length ? 'set' : ''}><b>{spanOf(q, true)}</b>
                {own.map(x => <button type="button" key={x.id} onClick={() => onOpen(x.id)}>{x.primary_goal}<small>{figures(x, all).filter(Boolean).length ? <Figures goal={x} all={all} /> : 'No milestones yet'}</small></button>)}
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
