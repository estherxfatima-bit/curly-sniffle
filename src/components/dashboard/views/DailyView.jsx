import { Droplets, Calendar as CalendarIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import ArcRing from '../../ui/ArcRing'
import Ring from '../../ui/Ring'
import { Mark } from '../../weekly/bits'
import DailyTodos from '../DailyTodos'
import FoodToday from '../../food/FoodToday'
import RoutinesToday from '../../wellness/RoutinesToday'
import '../../../food.css'
import '../../../wellness.css'
import MoodWidget from '../MoodWidget'
import CurrentlyReading from '../CurrentlyReading'
import DailyAgenda from '../../calendar/DailyAgenda'
import { SortableCard, DraggableCardList } from '../DraggableCard'
import AddWidgetMenu from '../AddWidgetMenu'
import BudgetRing from '../../finance/BudgetRing'
import QuickAddExpense from '../../finance/QuickAddExpense'
import DailyQuote from '../DailyQuote'
import BrainDump from '../../shared/BrainDump'
import NoteForTomorrow from '../NoteForTomorrow'
import PinterestPicture from '../PinterestPicture'
import { isPins, nextPins } from '../../../lib/pinterest'
import { useLook } from '../../../hooks/useLook'
import BusinessCard from '../../business/BusinessCard'
import { useBusinessSpaces } from '../../../hooks/useBusinessSpaces'
import { useEnergy } from '../../../hooks/useEnergy'
import { groupHabitsByTimeOfDay, smallOf } from '../../../lib/habitUtils'
import { StreakFlame, HabitName } from '../../shared/Drawn'
import useConfetti from '../../../hooks/useConfetti'

export const CARD_LABELS = {
  quote: 'Daily quote',
  todos: "Today's to-dos",
  habits: 'Habits',
  'mood-week': 'Mood this week',
  water: 'Hydration',
  reading: 'Currently reading',
  calendar: "Today's calendar",
  'finance-snapshot': 'Finance snapshot',
  'quick-add-expense': 'Quick add expense',
  'brain-dump': 'Brain dump',
  'note-tomorrow': 'Note for tomorrow',
  pinterest: 'Pinterest',
  business: 'Business: pressing',
  'business-week': 'Business: next 7 days',
  'business-each': 'Your businesses',
}

export const DEFAULT_ORDER = [
  { id: 'quote', size: 'wide' },
  { id: 'todos', size: 'wide' },
  { id: 'habits', size: 'wide' },
  { id: 'water', size: 'square' },
  { id: 'reading', size: 'square' },
  { id: 'calendar', size: 'wide' },
  { id: 'brain-dump', size: 'wide' },
  { id: 'note-tomorrow', size: 'square' },
]
// In the looks these sit in the slim column unless they've been moved.
const SLIM = ['quote', 'mood-week', 'water', 'reading', 'quick-add-expense', 'finance-snapshot', 'note-tomorrow']
const HYDRATION_GOAL = 2500

export default function DailyView({
  habits, weekTasks, hydration, focusMode, onWeekChange, onOpenPanel,
  cardOrder, onReorder, user, today, onDateChange,
  onHydrationAdd,
  financeTotalVariable, financeOverallBudget, onAddExpense,
  savedDailyQuote, onSaveDailyQuote, onToggleHabit,
  editing, onResize, onSide, onRemoveCard, onAddCard,
}) {
  const { look } = useLook()
  const isMember = useBusinessSpaces().spaces.length > 0
  const { burst, confettiNode } = useConfetti()
  // One priority is part of the to-do card now, and mood is in the How are you today button.
  const order = (cardOrder?.length ? cardOrder : DEFAULT_ORDER).filter(c => c.id !== 'priority' && c.id !== 'mood'), { low } = useEnergy()
  const groups = groupHabitsByTimeOfDay(habits), habitsDone = habits.filter(h => h.done).length

  function openPanel(type, data) { onOpenPanel({ type, data }) }

  const CARDS = {
    business: <BusinessCard />,
    'business-week': <BusinessCard show="week" />,
    'business-each': <BusinessCard show="each" />,

    quote: (
      <div className="card look-quote" style={{ textAlign: 'center' }}>
        <DailyQuote
          userId={user.id}
          date={today}
          savedQuote={savedDailyQuote}
          onSave={onSaveDailyQuote}
        />
      </div>
    ),

    todos: (
      <div className="card">
        <DailyTodos date={today} weekTasks={weekTasks} onDateChange={onDateChange} onWeekChange={onWeekChange} />
        <FoodToday userId={user.id} date={today} />
      </div>
    ),

    habits: (
      <div className="card card-personal"><div className="wk td td-habits">
        <header>
          <div><h2>Habits</h2>{habits.length > 0 && <p>{habitsDone} of {habits.length} done{low ? '. The small ones count today' : ''}</p>}</div>
          {habits.length > 0 && <Ring pct={Math.round((habitsDone / habits.length) * 100)} size={72} />}
        </header>
        {habits.length === 0 && <p className="wk-quiet">No habits yet. <Link to="/habits">Add some</Link></p>}
        {groups.map(group => <section key={group.key}>
          {groups.length > 1 && <h3>{group.label}</h3>}
          <div className="td-tiles">{group.habits.map(h => (
            <button type="button" key={h.id} data-find={h.id} aria-pressed={h.done} onClick={e => { e.stopPropagation(); if (!h.done) burst(e.clientX, e.clientY); onToggleHabit(h, low && !!smallOf(h)) }}><HabitName habit={low && !h.done && smallOf(h) ? { ...h, name: smallOf(h) } : h} size={34} />{h.done && h.streak >= 3 && <small><StreakFlame /> {h.streak}</small>}<Mark state={h.done ? 'done' : ''} /></button>
          ))}</div>
        </section>)}
        <RoutinesToday userId={user.id} date={today} />
      </div></div>
    ),

    'mood-week': (
      <div className="card card-wellness">
        <MoodWidget date={today} />
      </div>
    ),

    water: (
      <div className="card card-wellness">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <Droplets size={14} color="var(--wellness)" />
            <p className="mono">Hydration</p>
          </div>
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--wellness)', fontWeight: 500 }}>
            {hydration}/{HYDRATION_GOAL}ml
          </p>
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
          <ArcRing value={hydration} max={HYDRATION_GOAL} size={80} strokeWidth={8} color="var(--wellness)" label={`${Math.round((hydration / HYDRATION_GOAL) * 100)}%`} fontSize={14} />
        </div>
        <div style={{ display: 'flex', gap: 6, justifyContent: 'center', flexWrap: 'wrap' }}>
          {[150, 250, 500].map(ml => (
            <button key={ml} className="btn btn-xs btn-ghost" onClick={e => { e.stopPropagation(); onHydrationAdd(ml) }}>+{ml}ml</button>
          ))}
        </div>
      </div>
    ),

    reading: <CurrentlyReading />,

    calendar: (
      <div className="card card-finance">
        <Link to="/calendar" className="flex items-center justify-between mb-3" style={{ textDecoration: 'none', color: 'inherit' }}>
          <h3>Today's calendar</h3>
          <CalendarIcon size={14} color="var(--finance)" />
        </Link>
        <DailyAgenda />
      </div>
    ),

    'finance-snapshot': (
      <div className="card card-finance">
        <div className="flex items-center justify-between mb-3">
          <h3>Finance snapshot</h3>
          <Link to="/finance" style={{ fontSize: 12, color: 'var(--finance)', textDecoration: 'none' }} onClick={e => e.stopPropagation()}>Open →</Link>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <BudgetRing label="This month" spent={financeTotalVariable || 0} budget={financeOverallBudget || 0} size={84} />
          <p style={{ fontSize: 13, color: 'var(--text-2)' }}>
            {financeOverallBudget > 0
              ? (financeTotalVariable <= financeOverallBudget
                  ? `£${(financeOverallBudget - financeTotalVariable).toFixed(0)} left this month`
                  : `£${(financeTotalVariable - financeOverallBudget).toFixed(0)} over budget this month`)
              : `£${(financeTotalVariable || 0).toFixed(0)} spent this month`}
          </p>
        </div>
      </div>
    ),

    'quick-add-expense': (
      <div className="card card-finance">
        <h3 style={{ marginBottom: 10 }}>Quick add expense</h3>
        <div onClick={e => e.stopPropagation()}>
          <QuickAddExpense onAdd={onAddExpense} compact />
        </div>
      </div>
    ),

    'brain-dump': (
      <div onClick={e => e.stopPropagation()}>
        <BrainDump />
      </div>
    ),

    'note-tomorrow': (
      <div onClick={e => e.stopPropagation()}>
        <NoteForTomorrow today={today} />
      </div>
    ),
  }

  const another = nextPins(order)
  const available = Object.entries(CARD_LABELS)
    .map(([id, label]) => id === 'pinterest' && another ? [another, order.some(o => isPins(o.id)) ? 'Another Pinterest board' : label] : [id, label])
    .filter(([id]) => !order.some(o => o.id === id) && (!id.startsWith('business') || isMember))
    .map(([id, label]) => ({ id, label }))

  return (
    <div>
      {confettiNode}
      {focusMode ? (
        <div style={{ maxWidth: 680, margin: '0 auto' }}>{CARDS.todos}</div>
      ) : (
        <>
          {editing && (
            <div className="mb-4">
              <AddWidgetMenu available={available} onAdd={onAddCard} />
            </div>
          )}
          <DraggableCardList cardOrder={order} onReorder={onReorder} two={!!look} arranging={editing}>
            {order.map(({ id, size, side = isPins(id) || SLIM.includes(id) }, i) => (
              <SortableCard
                key={id}
                id={id}
                size={size}
                side={look ? side : undefined}
                place={i}
                onSide={() => onSide(id, !side)}
                editing={editing}
                onResize={s => onResize(id, s)}
                onRemove={() => onRemoveCard(id)}
                onClick={!id.startsWith('business') && !isPins(id) && id !== 'quote' && id !== 'todos' && id !== 'mood-week' && id !== 'reading' && id !== 'calendar' && id !== 'finance-snapshot' && id !== 'quick-add-expense' && id !== 'brain-dump' && id !== 'note-tomorrow' ? () => openPanel(id === 'habits' ? 'habits' : id === 'water' ? 'water' : id, { habits, tasks: weekTasks, hydration }) : undefined}
              >
                {isPins(id) ? <PinterestPicture userId={user.id} id={id} onAnother={another && (() => onAddCard(another, id))} /> : CARDS[id] || null}
              </SortableCard>
            ))}
          </DraggableCardList>
        </>
      )}
    </div>
  )
}
