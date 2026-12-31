import { addDays, differenceInCalendarDays, format, parseISO, startOfWeek } from 'date-fns'
import { monthOf, rangeOf } from './money'
import { supabase } from './supabase'
import { isExpectedDay } from './habitUtils'
import { QUARTERS, getQuarterFromDate, stalledDays } from './constants'

export const iso = d => format(d, 'yyyy-MM-dd')
export const mondayOf = d => startOfWeek(d, { weekStartsOn: 1 })
const must = ({ data, error }) => { if (error) throw error; return data || [] }
export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

// Everything the page shows about one person. Private things are left out for
// both people, so the two of you always see the same numbers.
export async function loadPerson(id, now = new Date()) {
  const from = iso(addDays(mondayOf(now), -21)), week = iso(mondayOf(now)), before = iso(addDays(mondayOf(now), -7))
  const [todos, weekly, habits, logs, goals, milestones, steps] = (await Promise.all([
    supabase.from('daily_todos').select('*').eq('user_id', id).gte('date', from).lte('date', iso(now)).order('created_at'),
    supabase.from('weekly_tasks').select('*').eq('user_id', id).in('week_start', [before, week]).order('created_at'),
    supabase.from('habits').select('*').eq('user_id', id).order('created_at'),
    supabase.from('habit_logs').select('habit_id, log_date').eq('user_id', id).gte('log_date', from),
    supabase.from('goals').select('*').eq('user_id', id).order('created_at'),
    supabase.from('milestones').select('*').eq('user_id', id).order('sort_order'),
    supabase.from('milestone_tasks').select('*').eq('user_id', id).order('sort_order'),
  ])).map(must)
  const open = list => list.filter(x => !x.is_private), seen = open(goals), ids = new Set(seen.map(g => g.id))
  const mine = milestones.filter(m => ids.has(m.goal_id)), inside = new Set(mine.map(m => m.id))
  const shown = open(habits), on = new Set(shown.map(h => h.id))
  return {
    id, todos: open(todos), weekly: open(weekly).filter(t => !t.dismissed), habits: shown, logs: logs.filter(l => on.has(l.habit_id)),
    goals: seen, milestones: mine, steps: steps.filter(s => inside.has(s.milestone_id)),
  }
}

// What someone planned for one day, and how much of it they did. A to-do that
// was carried to the next day still counts as not done on this one.
export function dayOf(person, day) {
  const date = parseISO(day), done = new Set(person.logs.filter(l => l.log_date === day).map(l => l.habit_id))
  const todos = person.todos.filter(t => t.date === day)
  const habits = person.habits.filter(h => done.has(h.id) || (!h.resting && h.frequency_type !== 'times_per_week' && iso(new Date(h.created_at)) <= day && isExpectedDay(h, date)))
  const finished = todos.filter(t => t.complete).length + done.size
  return { day, planned: todos.length + habits.length, done: finished, todos, habits: habits.map(h => ({ ...h, done: done.has(h.id) })) }
}

const kept = d => d.planned > 0 && d.done >= d.planned / 2

// Four weeks of days, how many of the last seven were kept up, and this week
// against last week.
export function consistency(person, now = new Date()) {
  const start = mondayOf(now), today = iso(now)
  const days = Array.from({ length: 28 }, (_, i) => iso(addDays(start, i - 21))).map(day => day > today ? { day, future: true } : dayOf(person, day))
  const past = days.filter(d => !d.future), seven = past.slice(-7)
  const share = monday => {
    const from = iso(monday), to = iso(addDays(monday, 6)), tasks = person.weekly.filter(t => t.week_start === from && !t.archived)
    const list = past.filter(d => d.day >= from && d.day <= to)
    const planned = list.reduce((n, d) => n + d.planned, 0) + tasks.length
    return planned ? Math.round(((list.reduce((n, d) => n + d.done, 0) + tasks.filter(t => t.complete).length) / planned) * 100) : null
  }
  return { weeks: [0, 7, 14, 21].map(i => days.slice(i, i + 7)), kept: seven.filter(kept).length, thisWeek: share(start), lastWeek: share(addDays(start, -7)) }
}
export const level = d => (d.future || !d.planned ? 0 : !d.done ? 1 : d.done >= d.planned ? 3 : 2)

export function goalProgress(goal, person) {
  if (goal.tracking_type === 'metric') {
    const target = Number(goal.metric_target ?? 0), at = Number(goal.metric_current ?? 0), unit = goal.metric_unit ? ` ${goal.metric_unit}` : ''
    return { pct: target > 0 ? Math.round((at / target) * 100) : 0, says: goal.metric_unit === '%' ? `${at}% there` : `${at.toLocaleString()} of ${target.toLocaleString()}${unit}`, met: 0, total: 0 }
  }
  if (goal.tracking_type === 'theme') {
    const under = person.goals.filter(g => g.parent_goal_id === goal.id), met = under.filter(g => goalProgress(g, person).pct >= 100).length
    return { pct: under.length ? Math.round((met / under.length) * 100) : 0, says: under.length ? `${met} of ${plural(under.length, 'goal')} done` : 'No goals under it yet', met, total: under.length, under }
  }
  const list = person.milestones.filter(m => m.goal_id === goal.id), met = list.filter(m => m.complete).length
  const credit = list.reduce((n, m) => {
    const steps = person.steps.filter(s => s.milestone_id === m.id)
    return n + (m.complete ? 1 : steps.length ? steps.filter(s => s.complete).length / steps.length : 0)
  }, 0)
  return { pct: list.length ? Math.round((credit / list.length) * 100) : 0, says: list.length ? `${met} of ${plural(list.length, 'milestone')} met` : 'No milestones yet', met, total: list.length }
}

// How lately a goal moved, in words.
export function momentum(goal, pct, now = new Date()) {
  if (pct >= 100) return { says: 'Done' }
  const still = stalledDays(goal, pct, now)
  if (still != null) return { says: `Hasn't moved in ${plural(Math.floor(still / 7), 'week')}`, stuck: true }
  if (!goal.last_progress_at || pct === 0) return { says: pct ? '' : 'Not started' }
  const days = differenceInCalendarDays(now, new Date(goal.last_progress_at))
  return { says: days <= 0 ? 'Moved today' : days === 1 ? 'Moved yesterday' : days < 14 ? `Moved ${days} days ago` : `Moved ${plural(Math.floor(days / 7), 'week')} ago` }
}

const MONTHS = { Q1: 'January to March', Q2: 'April to June', Q3: 'July to September', Q4: 'October to December' }
export const periodName = p => `${MONTHS[p.quarter] || 'The whole of'} ${p.year}`
export const periodNow = (now = new Date()) => ({ year: now.getFullYear(), quarter: getQuarterFromDate(now) })
export function shiftPeriod({ year, quarter }, by) {
  const i = QUARTERS.indexOf(quarter) + by
  return i < 0 ? { year: year - 1, quarter: 'Q4' } : i > 3 ? { year: year + 1, quarter: 'Q1' } : { year, quarter: QUARTERS[i] }
}
export const goalsIn = (person, p) => person.goals.filter(g => g.year === p.year && g.quarter === p.quarter)
export function metIn(person, p) {
  const ids = new Set(goalsIn(person, p).map(g => g.id)), list = person.milestones.filter(m => ids.has(m.goal_id))
  return { met: list.filter(m => m.complete).length, total: list.length, late: list.filter(m => !m.complete && m.target_date && m.target_date < iso(new Date())).length }
}
export const metLately = (person, goals, now = new Date()) => person.milestones.filter(m => goals.some(g => g.id === m.goal_id) && m.complete && m.completed_on && m.completed_on >= iso(addDays(now, -14))).sort((a, b) => (a.completed_on < b.completed_on ? 1 : -1))

// Budgets as a share of the month's limit. Your partner's comes from the
// database only if they've switched sharing on, and never with amounts.
export async function loadBudgets(me, partner, now = new Date()) {
  const kept = must(await supabase.from('dashboard_layout').select('card_order').eq('user_id', me).eq('view', 'money').maybeSingle())
  const starts = Number(kept?.card_order?.[0]?.starts) || 1, month = monthOf(now, starts), range = rangeOf(month, starts)
  const [limits, spent, theirs, sharing] = await Promise.all([
    supabase.from('budgets').select('amount, month_year').eq('user_id', me).is('category', null).in('month_year', [month, 'default']),
    supabase.from('variable_expenses').select('amount').eq('user_id', me).eq('is_transfer', false).gte('date', range.from).lte('date', range.to),
    supabase.rpc('get_partner_budget', { p_user_id: partner }),
    supabase.from('user_sharing_settings').select('share_finance').eq('user_id', me).maybeSingle(),
  ])
  const limit = Number(must(limits).find(b => b.month_year === month && Number(b.amount))?.amount || must(limits).find(b => b.month_year === 'default')?.amount || 0)
  return {
    mine: limit ? Math.round((must(spent).reduce((n, e) => n + Number(e.amount), 0) / limit) * 100) : null,
    theirs: theirs.error || !theirs.data ? null : Number(theirs.data.used), theirMonth: Number(theirs.data?.gone) || 0, sharing: !!sharing.data?.share_finance,
    month: Math.round(((differenceInCalendarDays(now, range.first) + 1) / range.days) * 100),
  }
}
export const pace = (pct, month) => (pct > 100 ? 'Over budget' : pct > month + 10 ? 'Spending fast' : 'On track')

export async function loadGiven(me, partner) {
  const [out, back] = await Promise.all([
    supabase.from('partner_assignments').select('*').eq('from_user_id', me).eq('to_user_id', partner),
    supabase.from('partner_assignments').select('*').eq('from_user_id', partner).eq('to_user_id', me),
  ])
  return [...must(out), ...must(back)].sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
}
export const isDone = a => a.complete_to && (!a.is_joint || a.complete_from)

// Puts a given task on someone's day or week, with the priority it was given.
const place = (a, userId, { to, date }) => {
  const linked = { user_id: userId, complete: false, priority_level: a.priority_level || null, partner_assignment_id: a.id, ...(a.note ? { notes: a.note } : {}) }
  return to === 'week'
    ? supabase.from('weekly_tasks').insert({ ...linked, week_start: date, area: 'Personal', action: '', frequency: 'One-off', specific_task: a.text, carried_forward: false })
    : supabase.from('daily_todos').insert({ ...linked, date, text: a.text, category: 'Personal' })
}
// Saying yes puts it where you chose. Ticking it there ticks it here.
export async function acceptGiven(a, userId, when) {
  const { error } = await place(a, userId, when)
  return error || (await supabase.from('partner_assignments').update({ status: 'accepted', planned_for: when.date, planned_in: when.to === 'week' ? 'week' : 'day' }).eq('id', a.id)).error
}
export const declineGiven = (a, why) => supabase.from('partner_assignments').update({ status: 'declined', decline_reason: why || null }).eq('id', a.id).then(r => r.error)

export async function giveTask({ me, partner, text, both, due, priority, week }) {
  const row = must(await supabase.from('partner_assignments').insert({ from_user_id: me, to_user_id: partner, text, is_joint: both, due_date: due || null, priority_level: priority || null }).select().single())
  // Your half of something you're both doing goes on your own list too.
  if (both) must(await place(row, me, due && !week ? { to: 'today', date: due } : { to: 'week', date: iso(mondayOf(new Date())) }))
  return row
}

export async function loadMessages(me, partner) {
  const between = (a, b) => supabase.from('comments').select('*').eq('user_id', a).eq('partner_id', b).order('created_at', { ascending: false }).limit(60)
  const [mine, theirs] = await Promise.all([between(me, partner), between(partner, me)])
  return [...must(mine), ...must(theirs)].sort((a, b) => (a.created_at < b.created_at ? -1 : 1))
}

export async function loadChallenge(me, partner) {
  const rows = must(await supabase.from('partner_challenges').select('*').in('created_by', [me, partner]).in('partner_id', [me, partner]).is('ended_at', null))
  return rows[0] || null
}

// Business tasks the two of you have open, in spaces you're both in.
export async function loadRundown(spaces, me, partner) {
  const both = spaces.filter(s => [me, partner].every(id => s.members.some(m => m.user_id === id)))
  if (!both.length) return null
  const items = must(await supabase.from('business_items').select('id, title, area_id, owner_id, due_date').in('space_id', both.map(s => s.id)).eq('kind', 'task').eq('done', false).in('owner_id', [me, partner]))
  const today = iso(new Date())
  return [me, partner].map(id => {
    const own = items.filter(i => i.owner_id === id), dated = own.filter(i => i.due_date).sort((a, b) => (a.due_date < b.due_date ? -1 : 1))
    return { id, open: own.length, late: dated.filter(i => i.due_date < today).length, next: dated.slice(0, 2) }
  })
}
