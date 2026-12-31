import { isExpectedDay, groupHabitsByTimeOfDay } from '../../lib/habitUtils'
import HabitTile from './HabitTile'

export default function TodayView({ habits, today, todayStr, logsByHabit, sims, onToggleLog, onEdit, onDelete }) {
  const todaysHabits = habits.filter(h => isExpectedDay(h, today))

  if (todaysHabits.length === 0) {
    return <div className="empty-state"><p>Nothing scheduled for today.</p></div>
  }

  const groups = groupHabitsByTimeOfDay(todaysHabits)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {groups.map(group => (
        <section key={group.key}>
          <p className="mono" style={{ fontSize: 11, color: 'var(--text-3)', marginBottom: 8 }}>{group.label}</p>
          <div className="hb-tiles">
            {group.habits.map(habit => (
              <HabitTile
                key={habit.id}
                habit={habit}
                logged={logsByHabit[habit.id]?.has(todayStr)}
                frozen={sims[habit.id]?.frozenDates?.has(todayStr)}
                streak={sims[habit.id]?.streak ?? 0}
                onToggle={() => onToggleLog(habit, todayStr)}
                onEdit={() => onEdit(habit)}
                onDelete={() => onDelete(habit.id)}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
