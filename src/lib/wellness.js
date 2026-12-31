// The thinking behind Wellness. Nothing here talks to the database.
import { addDays, addMonths, differenceInCalendarDays, endOfMonth, format, parseISO, startOfMonth, startOfWeek } from 'date-fns'

export const MOODS = [[1, 'Low'], [2, 'Meh'], [3, 'Okay'], [4, 'Good'], [5, 'Great']]
export const AREAS = ['Hair', 'Skin', 'Body', 'Appointments']
export const MOVES = ['Gym', 'Class', 'Walk', 'Run', 'Yoga', 'Swim', 'Cycle', 'HIIT', 'Other']
export const WATER = 2500
export const iso = d => format(d, 'yyyy-MM-dd')

// A routine comes round again from the last time you did it.
// Unless you've picked the day for the next one yourself.
export const comesRound = (r, from) => (r.frequency_unit === 'months' ? addMonths(from, r.frequency_value) : addDays(from, r.frequency_unit === 'weeks' ? r.frequency_value * 7 : r.frequency_value))
const picked = r => !!r.planned_for && (!r.last_done_date || r.planned_for > r.last_done_date)
export function nextDue(r) {
  if (picked(r)) return parseISO(r.planned_for)
  return r.last_done_date ? comesRound(r, parseISO(r.last_done_date)) : null
}
export function standing(r, now = new Date()) {
  const due = nextDue(r)
  if (!due) return { due: null, left: null, state: 'ask', says: 'Not done yet' }
  const left = differenceInCalendarDays(due, now), every = differenceInCalendarDays(comesRound(r, due), due), word = picked(r) ? 'Planned for' : 'Due'
  // Two weeks late, and longer than it usually takes to come round, means it was done and not logged.
  if (left < -14 && -left > Math.min(every, 30)) return { due, left, state: 'ask', says: r.last_done_date ? `Last logged ${format(parseISO(r.last_done_date), 'd MMMM')}` : 'Not done yet' }
  return { due, left, state: left <= 0 ? 'due' : left <= r.remind_days_before ? 'soon' : 'later', says: left === 0 ? `${word} today` : left === 1 ? `${word} tomorrow` : left < 0 ? `${-left} day${left === -1 ? '' : 's'} late` : left < 7 ? `${word} ${format(due, 'EEEE')}` : `${word} ${format(due, 'd MMMM')}` }
}
export const every = r => (r.frequency_value === 1 ? `Every ${r.frequency_unit.slice(0, -1)}` : `Every ${r.frequency_value} ${r.frequency_unit}`)
// What to do, or not do, around a routine: "stop retinol" 3 days before.
export function around(r, now = new Date()) {
  const s = standing(r, now), since = r.last_done_date ? differenceInCalendarDays(now, parseISO(r.last_done_date)) : null
  if (r.after_note && r.after_days && since != null && since >= 0 && since <= r.after_days) return r.after_note
  return r.before_note && r.before_days && s.state !== 'ask' && s.left != null && s.left <= r.before_days ? r.before_note : ''
}
export const inOrder = (list, now = new Date()) => { const rank = { due: 0, soon: 1, ask: 2, later: 3 }; return list.map(r => ({ r, s: standing(r, now) })).sort((a, b) => rank[a.s.state] - rank[b.s.state] || (a.s.due || 0) - (b.s.due || 0) || a.r.name.localeCompare(b.r.name)) }

// ── The beauty calendar ──
export const KINDS = [['Hair', '#e3b9c4'], ['Nails', '#f0b79c'], ['Brows and lashes', '#dba66b'], ['Skin', '#c9d3a4'], ['Makeup', '#ecd595'], ['Other', '#dccdb0']]
export function monthWeeks(month) {
  const first = startOfWeek(startOfMonth(month), { weekStartsOn: 1 }), n = Math.ceil((differenceInCalendarDays(endOfMonth(month), first) + 1) / 7)
  return Array.from({ length: n }, (_, w) => Array.from({ length: 7 }, (_, d) => iso(addDays(first, w * 7 + d))))
}
// Where each routine falls: the days it was done, when it's next due, and a
// guess at the times after that. Anything late waits on today.
export function onDays(routines, from, to, today) {
  const out = [], put = (day, r, is) => { if (day >= from && day <= to) out.push({ day, r, is }) }
  for (const r of routines) {
    for (const d of r.done_dates || []) put(d, r, 'done')
    const s = standing(r, parseISO(today))
    if (s.state === 'ask') continue
    let d = s.left < 0 ? parseISO(today) : s.due
    put(iso(d), r, picked(r) ? 'planned' : 'due')
    for (let i = 0; i < 400; i++) { d = comesRound(r, d); if (iso(d) > to) break; put(iso(d), r, 'later') }
  }
  return out
}
// Looks you have for more than a day, laid across one week without overlapping.
export function bands(looks, week) {
  const ends = []
  return looks.filter(l => l.ends && l.starts <= week[6] && l.ends >= week[0]).sort((a, b) => a.starts.localeCompare(b.starts) || b.ends.localeCompare(a.ends)).map(l => {
    const from = Math.max(0, week.indexOf(l.starts)), to = l.ends > week[6] ? 6 : week.indexOf(l.ends)
    let lane = ends.findIndex(e => e < from); if (lane < 0) lane = ends.length
    ends[lane] = to
    return { l, from, to, lane, first: l.starts >= week[0], last: l.ends <= week[6] }
  })
}
export function wearing(l, day) {
  if (!l.starts || !l.ends || day < l.starts || day > l.ends) return ''
  const n = differenceInCalendarDays(parseISO(day), parseISO(l.starts)), left = differenceInCalendarDays(parseISO(l.ends), parseISO(day))
  return `Day ${n + 1}, ${left === 0 ? 'comes out today' : `out ${left === 1 ? 'tomorrow' : left < 14 ? `in ${left} days` : `in ${Math.round(left / 7)} weeks`}`}`
}

const mean = l => l.reduce((n, x) => n + x, 0) / l.length
// One plain line about what goes with a better mood. Only when there are enough
// days on both sides, and the difference is big enough to mean something.
export function lookBack({ moods, logs, moves }) {
  const log = Object.fromEntries(logs.map(l => [l.log_date, l])), moved = new Set(moves.filter(m => !m.planned && m.type !== 'rest').map(m => m.log_date))
  const split = (test, known = () => true) => { const yes = [], no = []; moods.filter(m => known(m.log_date)).forEach(m => (test(m.log_date) ? yes : no).push(m.mood_score)); return yes.length >= 5 && no.length >= 5 ? mean(yes) - mean(no) : null }
  const found = [
    [split(d => moved.has(d)), 'on days you moved'],
    [split(d => log[d].sleep_hours >= 7, d => log[d]?.sleep_hours != null), 'after seven hours’ sleep or more'],
    [split(d => log[d].hydration_ml >= 1500, d => log[d]?.hydration_ml > 0), 'on days you drank 1.5 litres or more'],
  ].filter(([by]) => by != null && Math.abs(by) >= .4).sort((a, b) => Math.abs(b[0]) - Math.abs(a[0]))[0]
  return found ? `Lately your mood’s been ${found[0] > 0 ? 'higher' : 'lower'} ${found[1]}.` : ''
}

// Monday to Sunday, and what happened on each.
export const thisWeek = moves => { const mon = startOfWeek(new Date(), { weekStartsOn: 1 }); return Array.from({ length: 7 }, (_, i) => { const day = iso(addDays(mon, i)), on = moves.filter(m => m.log_date === day); return { day, did: on.some(m => !m.planned && m.type !== 'rest'), rest: on.some(m => !m.planned && m.type === 'rest'), plan: on.some(m => m.planned) } }) }
export const times = moves => { const w = thisWeek(moves); return moves.filter(m => !m.planned && m.type !== 'rest' && m.log_date >= w[0].day && m.log_date <= w[6].day).length }
