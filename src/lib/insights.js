// The sums behind Insights. Nothing here talks to the database, and nothing is
// estimated: if there isn't enough to go on, it gives the number and no advice.
import { addMonths, endOfMonth, format, getDaysInMonth, parseISO } from 'date-fns'
import { byCategory, isOutside, limitsFor, pounds, rangeOf, spending, weekLimits, withoutOutside } from './money.js'
import { inQuarter, progressOf, quarterNow } from './goals.js'

export const keyOf = d => format(d, 'yyyy-MM')
export const firstOf = key => parseISO(`${key}-01`)
export const shift = (key, by) => keyOf(addMonths(firstOf(key), by))
export const monthName = (key, now = new Date()) => format(firstOf(key), key.slice(0, 4) === String(now.getFullYear()) ? 'MMMM' : 'MMMM yyyy')
export const lastSix = key => [-5, -4, -3, -2, -1, 0].map(n => shift(key, n))
export const times = n => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`)
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const sum = list => list.reduce((s, v) => s + Number(v.amount), 0)
const inMonth = (date, key) => !!date && date.slice(0, 7) === key

// The month that's most use to open on. A new one has nothing in it for the first week.
export const startOn = (now = new Date()) => (now.getDate() <= 7 ? shift(keyOf(now), -1) : keyOf(now))

// ── To-dos ──
export const doneTodos = (d, key) => d.todos.filter(t => t.complete && inMonth(t.date, key))
const SAME = { Wellness: 'Health' } // a goal's name for it, and the to-do list's
const plain = name => (['Work', 'Personal', 'Creative', 'Health', 'Business'].includes(name) ? name.toLowerCase() : `for ${name}`)
const goalsFor = (d, key) => { const at = quarterNow(firstOf(key)), now = inQuarter(d.goals, at); return now.length ? now : d.goals.filter(g => g.quarter === 'Year' && g.year === at.year) }

export function todoCard(d, key) {
  const done = doneTodos(d, key), by = {}
  for (const t of done) { const c = t.category || 'Personal'; by[c] = (by[c] || 0) + 1 }
  const rows = Object.entries(by).sort((a, b) => b[1] - a[1]), card = { n: done.length, unit: done.length === 1 ? 'to-do done' : 'to-dos done', rows }
  if (!done.length) return card
  if (done.length >= 5) {
    // Something you have a goal for that hardly got a look in.
    const used = new Set(d.todos.map(t => t.category)), goal = goalsFor(d, key).filter(g => used.has(SAME[g.category] || g.category) && g.category !== 'Personal')
      .map(g => ({ g, cat: SAME[g.category] || g.category })).map(x => ({ ...x, n: by[x.cat] || 0 })).filter(x => x.n / done.length < .25).sort((a, b) => a.n - b.n)[0]
    if (goal) return { ...card, rows: by[goal.cat] ? rows : [...rows, [goal.cat, 0]], says: `${goal.n ? `Only ${goal.n}` : 'None'} ${goal.n === 1 ? 'was' : 'were'} ${plain(goal.cat)}`, why: `One of your goals is “${goal.g.primary_goal}”.`, plan: { say: `Plan something ${plain(goal.cat)}`, area: goal.g.category === 'Wellness' ? 'Health/Wellness' : goal.g.category } }
  }
  const [top, n] = rows[0]
  return { ...card, says: rows.length === 1 ? `All of them were ${plain(top)}` : n / done.length >= .5 ? `Most were ${plain(top)}` : 'A good mix this month' }
}

// ── Habits ──
export function habitCard(d, key, now = new Date()) {
  const end = format(endOfMonth(firstOf(key)), 'yyyy-MM-dd'), count = {}
  for (const l of d.logs) if (inMonth(l.log_date, key)) count[l.habit_id] = (count[l.habit_id] || 0) + 1
  const all = d.habits.filter(h => count[h.id] || (!h.resting && (h.created_at || '').slice(0, 10) <= end)).map(h => ({ id: h.id, name: h.name, emoji: h.emoji, n: count[h.id] || 0 })).sort((a, b) => b.n - a.n)
  const ticked = all.filter(h => h.n), not = all.filter(h => !h.n), n = ticked.reduce((s, h) => s + h.n, 0), card = { n, unit: n === 1 ? 'habit tick' : 'habit ticks', ticked, not }
  if (!all.length) return card
  if (key === keyOf(now) && now.getDate() <= 7) return card // too soon to say
  if (!n) return { ...card, says: all.length > 1 ? `None of your ${all.length} habits got a tick` : 'It didn’t get a tick', focus: true }
  if (all.length >= 4 && ticked.length <= all.length / 2) return { ...card, says: `${ticked.length} of your ${all.length} habits got a tick`, focus: d.habits.filter(h => !h.resting).length > 3 }
  return { ...card, says: ticked.length > 1 && ticked[0].n === ticked[1].n ? (not.length ? `${ticked.length} of your ${all.length} habits got a tick` : 'Every habit got a tick') : `${ticked[0].name} was your steadiest` }
}

// ── Money. By the week for anyone who budgets that way. ──
export const spentIn = (d, key) => { const r = rangeOf(key, d.money.starts); return spending(d.spent).filter(v => v.date >= r.from && v.date <= r.to && !isOutside(v, d.money.outside)) }
export function moneyCard(d, key, now = new Date()) {
  const { starts, outside, week } = d.money, mine = spentIn(d, key), r = rangeOf(key, starts), today = format(now, 'yyyy-MM-dd'), isNow = today >= r.from && today <= r.to
  const days = isNow ? Math.max(1, Math.round((now - r.first) / 864e5)) : r.days, weekly = week && days >= 7, share = weekly ? 7 / days : 1, spent = sum(mine) * share
  const card = { n: pounds(spent), unit: weekly ? 'a week' : 'spent', raw: spent, rows: [] }
  if (!mine.length) return { ...card, unit: 'logged' }
  const kept = withoutOutside(limitsFor(d.budgets, key), outside), limits = weekly ? weekLimits(kept) : kept, cats = byCategory(mine.map(v => ({ ...v, amount: Number(v.amount) * share })), limits).filter(c => c.spent >= .5)
  const budget = limits.total || Object.values(limits.cats).reduce((s, n) => s + n, 0), rows = cats.slice(0, 4).map(c => ({ name: c.name, spent: c.spent, limit: c.limit, over: c.over >= 1 }))
  const full = { ...card, rows, note: budget ? `Your budget is ${pounds(budget)}${weekly ? ' a week' : ''}` : '' }
  // A few days' worth isn't enough to say anything about a month.
  if (new Set(mine.map(v => v.date)).size < 5) return { ...full, says: 'Only a few days are logged' }
  const worst = cats.find(c => c.over >= 1), extra = weekly ? ' a week' : ''
  if (worst) return { ...full, says: `${worst.name} went over by ${pounds(worst.over)}${extra}`, budget: 'Change a budget' }
  if (budget && spent - budget >= 1) return { ...full, says: `Over by ${pounds(spent - budget)}${extra}`, budget: 'Change a budget' }
  if (budget) return { ...full, says: isNow ? 'Within budget so far' : `Under budget by ${pounds(budget - spent)}${extra}` }
  return { ...full, says: `Most went on ${cats[0]?.name || 'other things'}`, budget: 'Set a budget' }
}

// ── Goals: what moved, going by milestones met, linked tasks done and amounts updated. ──
export function movesOn(d, goal, key) {
  const ids = new Set([goal.id, ...d.goals.filter(g => g.parent_goal_id === goal.id).map(g => g.id)])
  const steps = d.milestones.filter(m => ids.has(m.goal_id) && m.complete && inMonth(m.completed_on, key)).length + d.todos.filter(t => ids.has(t.goal_id) && t.complete && !t.weekly_task_ref_id && inMonth(t.date, key)).length + d.weekly.filter(t => ids.has(t.goal_id) && t.complete && inMonth(t.week_start, key)).length
  const updated = d.metrics.some(m => ids.has(m.goal_id) && inMonth(m.recorded_at, key)) || (goal.tracking_type === 'metric' && inMonth(goal.last_progress_at, key))
  return { steps, moved: steps > 0 || updated }
}
// Everything ticked, and none of it after this month.
const finishedBy = (d, g, key) => progressOf(g, { goals: d.goals, milestones: d.milestones, steps: [] }).pct >= 100 && !d.milestones.some(m => m.goal_id === g.id && (m.completed_on || '').slice(0, 7) > key)
export function goalCard(d, key, now = new Date()) {
  const goals = goalsFor(d, key), rows = goals.map(g => ({ id: g.id, goal: g, name: g.primary_goal, ...movesOn(d, g, key) })).map(r => ({ ...r, finished: finishedBy(d, r.goal, key) })), ok = r => r.moved || r.finished, n = rows.filter(ok).length, moved = rows.filter(r => r.moved).length
  const card = { n, moved, of: goals.length, unit: rows.some(r => r.finished) ? 'goals moved or finished' : 'goals moved', rows }
  if (!goals.length) return card
  const still = rows.filter(r => !ok(r)), live = still.find(r => r.goal.quarter === 'Year' ? r.goal.year === now.getFullYear() : r.goal.quarter === quarterNow(now).q && r.goal.year === now.getFullYear())
  return { ...card, says: !still.length ? rows.every(r => r.finished) ? 'Every goal is finished' : 'Nothing left behind' : !n ? 'Nothing done towards them yet' : still.length === 1 ? 'One didn’t move' : `${still.length} didn’t move`, plan: live && { say: 'Add one small step', area: live.goal.category === 'Wellness' ? 'Health/Wellness' : live.goal.category, goal: live.goal } }
}

// ── Mood ──
const FEEL = { 1: 'low', 2: 'meh', 3: 'okay', 4: 'good', 5: 'great' }, avg = l => l.reduce((a, b) => a + b, 0) / l.length
const DAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays']
export const PATTERN_DAYS = 30, PATTERN_MOVES = 8
export function moodCard(d, key) {
  const mine = d.moods.filter(m => inMonth(m.log_date, key)), by = Object.fromEntries(mine.map(m => [Number(m.log_date.slice(8)), m.mood_score])), card = { n: mine.length, unit: mine.length === 1 ? 'day logged' : 'days logged', by, days: getDaysInMonth(firstOf(key)), blank: (firstOf(key).getDay() + 6) % 7 }
  if (!mine.length) return card
  const good = mine.filter(m => m.mood_score >= 4).length, low = mine.filter(m => m.mood_score <= 2).length, most = good > mine.length / 2 ? 'good' : low > mine.length / 2 ? 'harder' : null
  return { ...card, says: mine.length < 3 ? mine.map(m => FEEL[m.mood_score]).map(w => w[0].toUpperCase() + w.slice(1)).join(', then ') : most === 'good' ? 'Mostly good days' : most ? 'More hard days than good' : 'A mix of days' }
}
// Two things moods can show, from the year up to this month, once there's enough logged.
export function patterns(d, key) {
  const from = shift(key, -11), within = date => date.slice(0, 7) >= from && date.slice(0, 7) <= key, moods = d.moods.filter(m => within(m.log_date)), all = avg(moods.map(m => m.mood_score))
  const days = DAYS.map((name, i) => ({ name, list: moods.filter(m => parseISO(m.log_date).getDay() === i).map(m => m.mood_score) })).filter(x => x.list.length >= 3).map(x => ({ name: x.name, n: avg(x.list) })).sort((a, b) => b.n - a.n)
  const moved = new Set(d.workouts.filter(w => within(w.log_date)).map(w => w.log_date)), on = moods.filter(m => moved.has(m.log_date)).map(m => m.mood_score), off = moods.filter(m => !moved.has(m.log_date)).map(m => m.mood_score), gap = avg(on) - avg(off)
  return [
    { id: 'day', have: moods.length, need: PATTERN_DAYS, title: 'Your best day of the week', says: days.length < 4 ? 'Your logged days are bunched together. A few more on other days will show it.' : days[0].n - all >= .3 ? `${days[0].name} tend to be your best.` : 'No day stands out. They’re much the same.' },
    { id: 'move', have: on.length, need: PATTERN_MOVES, title: 'Does moving lift your mood?', unit: 'workouts on days you log a mood', says: off.length < PATTERN_MOVES ? 'Log a few moods on rest days too, and it can compare them.' : gap >= .3 ? 'Yes, days you move tend to feel better.' : gap <= -.3 ? 'Not so far. Days you move have felt a bit harder.' : 'About the same either way, so far.' },
  ]
}

// ── Comparing months ──
export const MEASURES = {
  todos: (d, k) => doneTodos(d, k).length, habits: (d, k) => d.logs.filter(l => inMonth(l.log_date, k)).length, money: (d, k) => Math.round(sum(spentIn(d, k))),
  goals: (d, k) => goalCard(d, k).moved || 0, moods: (d, k) => d.moods.filter(m => inMonth(m.log_date, k)).length, workouts: (d, k) => d.workouts.filter(w => inMonth(w.log_date, k)).length,
}
export function headline(d, key, now = new Date()) {
  const n = MEASURES.todos(d, key), before = MEASURES.todos(d, shift(key, -1)), any = ['todos', 'habits', 'money', 'moods', 'workouts'].some(m => MEASURES[m](d, key))
  if (key === keyOf(now)) return `${format(now, 'MMMM')} so far`
  if (!any) return 'Nothing logged this month'
  if (!n && !before) return `Your ${format(firstOf(key), 'MMMM')}`
  if (n < before) return `Quieter than ${format(firstOf(shift(key, -1)), 'MMMM')}`
  if (n === before) return `Much like ${format(firstOf(shift(key, -1)), 'MMMM')}`
  for (let i = 1; i <= 12; i++) { const k = shift(key, -i); if (MEASURES.todos(d, k) >= n) return `Your busiest month since ${format(firstOf(k), 'MMMM')}` }
  return 'Your busiest month yet'
}
export function yearOf(d, year, now = new Date()) {
  const keys = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`), last = keyOf(now)
  const row = (id, one, many, money) => {
    const list = keys.map(k => (k > last ? null : MEASURES[id](d, k))), total = list.reduce((s, n) => s + (n || 0), 0), top = Math.max(0, ...list.map(n => n || 0)), at = list.indexOf(top), full = list.filter(n => n).length
    return { id, list, total: money ? pounds(total) : total, unit: money ? many : plural(total, one, many).replace(/^\d+ /, ''), says: !top || full < 2 ? '' : `Most in ${format(firstOf(keys[at]), 'MMMM')}` }
  }
  return [row('todos', 'to-do done', 'to-dos done'), row('habits', 'habit tick', 'habit ticks'), row('moods', 'mood logged', 'moods logged'), row('workouts', 'workout', 'workouts'), row('money', '', 'spent', true)]
}
