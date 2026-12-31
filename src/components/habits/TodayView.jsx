import { format } from 'date-fns'
import { groupHabitsByTimeOfDay, isExpectedDay, weekCount } from '../../lib/habitUtils'
import HabitTile from './HabitTile'

export default function TodayView({ habits, today, todayStr, monday, logsByHabit, smalls, sims, low, busy, onTick, onEdit, onRest, onDelete }) {
  const list = habits.filter(h => isExpectedDay(h, today) || logsByHabit[h.id]?.has(todayStr)), groups = list.length > 6 ? groupHabitsByTimeOfDay(list) : [{ key: 'all', habits: groupHabitsByTimeOfDay(list).flatMap(g => g.habits) }]
  if (!list.length) return <p className="wk-empty">Nothing planned for {format(today, 'EEEE')}. Enjoy it.</p>
  return groups.map(group => (
    <section key={group.key} className="hb-group">
      {groups.length > 1 && <h2>{group.label}</h2>}
      <div className="hb-tiles">{group.habits.map(h => (
        <HabitTile key={h.id} habit={h} sim={sims[h.id]} low={low} count={logsByHabit[h.id]?.size || 0} done={!!logsByHabit[h.id]?.has(todayStr)} small={smalls.has(`${h.id}:${todayStr}`)} week={weekCount(logsByHabit[h.id] || new Set(), monday)} busy={busy}
          onTick={(e, small) => onTick(h, todayStr, small, e)} onEdit={() => onEdit(h)} onRest={() => onRest(h, true)} onDelete={() => onDelete(h.id)} />
      ))}</div>
    </section>
  ))
}
