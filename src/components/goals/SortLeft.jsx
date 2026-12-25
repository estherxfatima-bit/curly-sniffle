import { spanOf, step, inQuarter } from '../../lib/goals'
import { useSave } from '../../hooks/useSave'
import { Pick, Side } from '../money/bits'

// What happens to each milestone that didn't get finished. The old quarter keeps its record.
export default function SortLeft({ at, left, all, add, tick, settle, onClose }) {
  const goals = inQuarter(all.goals, at).filter(g => g.tracking_type !== 'metric'), before = step(at, -1), { run, note, busy } = useSave()
  const bring = (m, goalId) => run(async () => { await add('milestones', { goal_id: goalId, title: m.title, target_date: null, sort_order: all.milestones.filter(x => x.goal_id === goalId).length }); await settle(m.id) })
  return (
    <Side title={`Left from ${spanOf(before.q)}`} onClose={onClose}>
      <p className="wk-quiet">Choose what happens to each one. {spanOf(before.q)} keeps its own record either way.</p>{note}
      {left.map(m => { const from = all.goals.find(g => g.id === m.goal_id); return (
        <div className="gl-left" key={m.id}><p>{m.title}<small>{from.primary_goal}</small></p>
          <div>{goals.length > 0 && <Pick label={`Bring ${m.title} into`} value="" options={[['', 'Bring into…'], ...goals.map(g => [g.id, g.primary_goal])]} onChange={id => id && bring(m, id)} />}
            <button className="wk-link" disabled={busy} onClick={() => run(async () => { await tick('milestones', m, m.goal_id); await settle(m.id) })}>It’s done</button><button className="wk-link" disabled={busy} onClick={() => run(() => settle(m.id))}>Leave it</button></div></div>
      ) })}
      {!left.length && <p className="gl-done">All sorted.</p>}
    </Side>
  )
}
