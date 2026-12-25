// The sums behind Goals. Nothing here talks to the database.
import { differenceInCalendarDays, endOfQuarter, format, parseISO } from 'date-fns'
import { getQuarterFromDate, priorityRank } from './constants.js'

export const QS = ['Q1', 'Q2', 'Q3', 'Q4']
const SPAN = { Q1: ['January to March', 'Jan to Mar'], Q2: ['April to June', 'Apr to Jun'], Q3: ['July to September', 'Jul to Sep'], Q4: ['October to December', 'Oct to Dec'] }
export const spanOf = (q, short) => SPAN[q][short ? 1 : 0]
export const quarterNow = (now = new Date()) => ({ year: now.getFullYear(), q: getQuarterFromDate(now) })
export const step = ({ year, q }, by) => { const n = year * 4 + QS.indexOf(q) + by; return { year: Math.floor(n / 4), q: QS[((n % 4) + 4) % 4] } }
export const order = ({ year, q }) => year * 4 + QS.indexOf(q)
export const starts = ({ year, q }) => new Date(year, QS.indexOf(q) * 3, 1)

export function timeLeft(at, now = new Date()) {
  const start = starts(at), days = differenceInCalendarDays(endOfQuarter(start), now), to = differenceInCalendarDays(start, now)
  const say = n => (n >= 14 ? `${Math.floor(n / 7)} weeks` : `${n} day${n === 1 ? '' : 's'}`)
  return to > 0 ? `starts in ${say(to)}` : days < 0 ? 'finished' : days === 0 ? 'last day' : `${say(days)} to go`
}

// Milestones in the order they're due, those without a date last.
export const milestonesOf = (goal, milestones) => milestones.filter(m => m.goal_id === goal.id).sort((a, b) => (a.target_date || '9').localeCompare(b.target_date || '9') || a.sort_order - b.sort_order)
export const byRank = (a, b) => priorityRank(a.priority_level) - priorityRank(b.priority_level) || a.created_at?.localeCompare(b.created_at)

// Never says 100% while something is still open.
const percent = (n, of) => (of > 0 ? (n < of ? Math.min(99, Math.round((n / of) * 100)) : 100) : 0)

export function progressOf(goal, { goals, milestones, steps }) {
  if (goal.tracking_type === 'metric') { const to = Number(goal.metric_target || 0); return { pct: to > 0 ? Math.round((Number(goal.metric_current || 0) / to) * 100) : 0, done: 0, total: 0, part: 0 } }
  if (goal.tracking_type === 'theme') { const own = goals.filter(g => g.parent_goal_id === goal.id && g.quarter !== 'Year'), done = own.filter(g => progressOf(g, { goals, milestones, steps }).pct >= 100).length; return { pct: 0, done, total: own.length, part: done } }
  const own = milestones.filter(m => m.goal_id === goal.id)
  const credit = m => { if (m.complete) return 1; const s = steps.filter(x => x.milestone_id === m.id); return s.length ? s.filter(x => x.complete).length / s.length : 0 }
  const part = own.reduce((n, m) => n + credit(m), 0)
  return { pct: percent(part, own.length), done: own.filter(m => m.complete).length, total: own.length, part }
}
// Several goals as one figure. Steps count towards a milestone that isn't finished yet.
export function together(goals, all) { const p = goals.map(g => progressOf(g, all)), sum = k => p.reduce((s, x) => s + x[k], 0); return { done: sum('done'), total: sum('total'), pct: percent(sum('part'), sum('total')) } }
// What to show beside a goal: its percentage, then what that's made of.
export function figures(goal, all) {
  const p = progressOf(goal, all)
  if (goal.tracking_type === 'metric') return goal.metric_unit === '%' ? [`${Number(goal.metric_current || 0)}%`, ''] : [Number(goal.metric_target) > 0 ? `${p.pct}%` : '', amount(goal)]
  return p.total ? [`${goal.tracking_type === 'theme' ? percent(p.done, p.total) : p.pct}%`, `${p.done} of ${p.total}`] : ['', '']
}

export const inQuarter = (goals, at) => goals.filter(g => g.year === at.year && g.quarter === at.q).sort(byRank)
// Unfinished milestones from the quarter before that haven't been dealt with.
export function leftOver({ goals, milestones }, at, sorted = []) {
  const ids = new Set(inQuarter(goals, step(at, -1)).map(g => g.id)), gone = new Set(sorted)
  return milestones.filter(m => ids.has(m.goal_id) && !m.complete && !gone.has(m.id))
}
export const dated = d => { const x = parseISO(d); return format(x, Math.abs(differenceInCalendarDays(x, new Date())) < 200 ? 'd MMMM' : 'd MMMM yyyy') }
export const amount = g => { const n = v => Number(v || 0).toLocaleString('en-GB'), u = g.metric_unit || ''; return u === '%' ? `${n(g.metric_current)}% there` : /^[£$€]$/.test(u) ? `${u}${n(g.metric_current)} of ${u}${n(g.metric_target)}` : `${n(g.metric_current)} of ${n(g.metric_target)}${u ? ` ${u}` : ''}` }
