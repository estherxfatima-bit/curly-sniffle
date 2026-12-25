import { addDays, format, parseISO } from 'date-fns'
import { supabase } from './supabase'
import { withNetworkRetry } from './network'
import { priorityRank } from './constants'
import { iso } from './partners'

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
export const VIEWS = [['list', 'List'], ['table', 'Table'], ['cards', 'Cards'], ['kanban', 'Kanban']]
export const OFTEN = [['One-off', 'Once'], ['2x/week', 'Twice a week'], ['3x/week', '3 times a week'], ['Daily', 'Daily'], ['Days', 'Pick days']]
const TIMES = { Daily: 7, '3x/week': 3, '2x/week': 2 }
export const STATES = [['done', 'Done'], ['partly', 'Partly'], ['not_done', 'Not done']]

// ── Categories. The id is what's saved on a task; the name and colour are each person's own. ──
const START = [
  ['Career', '#2f4c9c'], ['Business', '#66681c'], ['Creative', '#b5521a'], ['Personal', '#ad2f5c'], ['Lifestyle', '#0f6c86'], ['Financial', '#1f6b66', 'Money'],
  ['Health/Wellness', '#74478a', 'Health'], ['Work (9–5)', '#5b5047', 'Work'], ['Other', '#7a5a3c'],
].map(([id, colour, name]) => ({ id, colour, name: name || id }))
const SPARE = ['#3b5f8a', '#8a5a00', '#87322a', '#3f6b34']
export function categories(mine, tasks = []) {
  const list = START.map(c => ({ ...c, ...(mine || []).find(m => m.id === c.id) }))
  for (const m of mine || []) if (!list.some(c => c.id === m.id)) list.push(m)
  // Something typed in before this page had its own categories.
  for (const { area } of tasks) if (area && !list.some(c => c.id === area)) list.push({ id: area, name: area, colour: SPARE[list.length % SPARE.length] })
  return list
}
export const isBuiltIn = id => START.some(c => c.id === id)
export const areaOfGoal = goal => (goal.category === 'Wellness' ? 'Health/Wellness' : goal.category)
export function colourVars(colour) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(colour.slice(i, i + 2), 16) / 255).map(v => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4))
  return { '--k': colour, '--on-k': .2126 * r + .7152 * g + .0722 * b > .24 ? '#22140c' : '#fffaf0' }
}

// ── What a task is, and how it's going ──
export const stateOf = t => (t.complete ? 'done' : t.outcome || '')
export const plannedDays = t => (t.plan_days?.length ? t.plan_days : t.day_of_week != null ? [t.day_of_week] : [])
export const oftenOf = t => (plannedDays(t).length && !TIMES[t.frequency] ? 'Days' : TIMES[t.frequency] ? t.frequency : 'One-off')
export const target = t => TIMES[t.frequency] || Math.max(1, plannedDays(t).length)
export const doneDays = t => t.done_days || []
export const asPlan = days => (days.length === 1 ? { day_of_week: days[0], plan_days: null } : { day_of_week: null, plan_days: days.length ? [...days].sort() : null })

// Today as 0 to 6, or -1 before the week starts and 7 once it's over.
export function dayNow(weekStart, now = new Date()) {
  const today = iso(now)
  return today < weekStart ? -1 : today > iso(addDays(parseISO(weekStart), 6)) ? 7 : (now.getDay() + 6) % 7
}
export function dayState(t, d, now) {
  if (doneDays(t).includes(d)) return 'done'
  const due = t.frequency === 'Daily' || plannedDays(t).includes(d)
  return due && d < now && !t.complete ? 'not_done' : ''
}
export function whenText(t, now) {
  const often = oftenOf(t), days = plannedDays(t), n = doneDays(t).length
  if (target(t) > 1 && n && !t.complete) return `${n} of ${target(t)}`
  if (often === 'Days') return days.length === 1 ? (days[0] === now ? 'Today' : DAYS[days[0]]) : days.map(d => DAYS[d].slice(0, 3)).join(', ')
  return often === 'One-off' ? '' : OFTEN.find(o => o[0] === often)[1]
}
export const howItWent = t => (target(t) > 1 ? `You planned ${t.frequency === 'Daily' ? 'every day' : `${target(t)} times`} and did it ${['no times', 'once', 'twice'][doneDays(t).length] || `${doneDays(t).length} times`}.` : plannedDays(t).length ? `Planned for ${DAYS[plannedDays(t)[0]]}.` : '')

export const live = tasks => tasks.filter(t => !t.dismissed)
export const byPriority = (a, b) => priorityRank(a.priority_level) - priorityRank(b.priority_level)
export const unanswered = tasks => live(tasks).filter(t => !stateOf(t))

// ── Loading and saving ──
const must = ({ data, error }) => { if (error) throw error; return data }

export async function loadWeek(userId, week) {
  const tasks = must(await supabase.from('weekly_tasks').select('*').eq('user_id', userId).eq('week_start', week).eq('archived', false).order('created_at'))
  if (!tasks.length) return tasks
  const kept = must(await supabase.from('weekly_private_notes').select('*').in('task_id', tasks.map(t => t.id)))
  return tasks.map(t => { const p = kept.find(k => k.task_id === t.id); return p ? { ...t, notes: p.note, noteIsMine: true } : t })
}

// Tasks set to happen every week are made again when the week begins.
export async function repeatLastWeek(userId, week, tasks) {
  const before = must(await supabase.from('weekly_tasks').select('*').eq('user_id', userId).eq('week_start', iso(addDays(parseISO(week), -7))).eq('recurring', true))
  const missing = before.filter(b => !tasks.some(t => t.recurring && t.area === b.area && t.specific_task === b.specific_task))
  if (!missing.length) return []
  return must(await supabase.from('weekly_tasks').insert(missing.map(t => ({
    user_id: userId, week_start: week, area: t.area, action: t.action, frequency: t.frequency, specific_task: t.specific_task, goal_id: t.goal_id,
    day_of_week: t.day_of_week, plan_days: t.plan_days, priority_level: t.priority_level, is_private: t.is_private ?? false, recurring: true, complete: false, carried_forward: false,
  }))).select())
}

export const addTasks = async (userId, week, rows) => must(await withNetworkRetry(() => supabase.from('weekly_tasks').insert(rows.map(r => ({
  user_id: userId, week_start: week, area: 'Personal', action: '', frequency: 'One-off', complete: false, carried_forward: false, ...r,
}))).select()))

export const change = async (id, patch) => { must(await supabase.from('weekly_tasks').update(patch).eq('id', id).select('id').single()); return patch }

// Done, partly or not done. The last two always come with a reason.
export async function answer(task, { state, note, mine }) {
  const words = note.trim()
  if (state !== 'done' && !words) throw new Error('Add a few words first.')
  if (mine && words) must(await supabase.from('weekly_private_notes').upsert({ task_id: task.id, user_id: task.user_id, note: words }, { onConflict: 'task_id' }))
  const patch = { complete: state === 'done', outcome: state === 'done' ? null : state, completed_on: state === 'done' ? iso(new Date()) : null, notes: mine ? null : words || null }
  await change(task.id, patch)
  if (task.noteIsMine && !(mine && words)) must(await supabase.from('weekly_private_notes').delete().eq('task_id', task.id))
  return { ...patch, notes: words || null, noteIsMine: !!(mine && words) }
}

// Copies a task into another week. The old one stays where it was, with its
// reason, but the links to Business and to a partner's task move to the new one.
export async function bringForward(task, week) {
  const [row] = await addTasks(task.user_id, week, [{
    area: task.area, action: task.action, frequency: task.frequency, specific_task: task.specific_task, goal_id: task.goal_id, milestone_id: task.milestone_id,
    plan_days: task.plan_days, day_of_week: task.day_of_week, subtasks: task.subtasks || [], time_allocation: task.time_allocation, is_private: task.is_private ?? false,
    priority_level: task.priority_level, business_item_id: task.business_item_id, partner_assignment_id: task.partner_assignment_id,
    carried_forward: true, carried_from: task.id, prev_notes: task.noteIsMine ? null : task.notes || null,
  }])
  if (task.business_item_id || task.partner_assignment_id) await change(task.id, { business_item_id: null, partner_assignment_id: null })
  return row
}
export async function takeBack(row, from) {
  must(await supabase.from('weekly_tasks').delete().eq('id', row.id))
  if (from && (from.business_item_id || from.partner_assignment_id)) await change(from.id, { business_item_id: from.business_item_id, partner_assignment_id: from.partner_assignment_id })
}

export const weekName = week => { const a = parseISO(week), b = addDays(a, 6); return `${format(a, a.getMonth() === b.getMonth() ? 'd' : 'd MMMM')} to ${format(b, 'd MMMM')}` }
