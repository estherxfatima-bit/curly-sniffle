import { addDays, format, parseISO } from 'date-fns'
import { supabase } from './supabase'
import { withNetworkRetry } from './network'
import { DEFAULT_TODO_CATEGORIES, TODO_CATEGORY_COLOR_PALETTE, priorityRank } from './constants'
import { doneDays, target } from './weekly'
import { iso } from './partners'
import { USUAL, readWhen, timed } from './when'

const must = ({ data, error }) => { if (error) throw error; return data }
const table = () => supabase.from('daily_todos')

// ── Categories. A name and a colour, each person's own. ──
export async function loadCategories(userId) {
  const mine = must(await supabase.from('todo_categories').select('name, colour').eq('user_id', userId))
  return mine.length ? mine : DEFAULT_TODO_CATEGORIES
}
export function withUsed(saved, todos) {
  const list = saved.map(c => ({ id: c.name, name: c.name, colour: c.colour }))
  for (const { category } of todos) if (category && !list.some(c => c.id === category)) list.push({ id: category, name: category, colour: TODO_CATEGORY_COLOR_PALETTE[list.length % TODO_CATEGORY_COLOR_PALETTE.length] })
  return list
}
export async function saveCategories(userId, before, list) {
  must(await supabase.from('todo_categories').upsert(list.map(c => ({ user_id: userId, name: c.name, colour: c.colour })), { onConflict: 'user_id,name' }))
  const gone = before.map(c => c.name).filter(n => !list.some(c => c.name === n))
  if (gone.length) must(await supabase.from('todo_categories').delete().eq('user_id', userId).in('name', gone))
  return list.map(({ name, colour }) => ({ name, colour }))
}
const FROM_AREA = { Career: 'Work', 'Work (9–5)': 'Work', Creative: 'Creative', 'Health/Wellness': 'Health', Wellness: 'Health', Health: 'Health' }
export const fromArea = area => FROM_AREA[area] || 'Personal'

// ── Loading and saving ──
// An earlier day also shows what was moved on from it.
export async function loadDay(userId, date, today) {
  let query = table().select('*').eq('user_id', userId).eq('date', date).order('created_at')
  if (date >= today) query = query.eq('archived', false)
  return must(await query)
}
export const addTodos = async (userId, date, rows) => must(await withNetworkRetry(() => table().insert(rows.map(r => ({ user_id: userId, date, category: 'Personal', complete: false, ...r }))).select()))
// A to-do as it was typed, with any time in its title taken out and set, and a reminder just before.
export function fromTitle(text, date, before = USUAL) {
  const w = readWhen(text, date)
  return w ? { date: w.date, row: { text: w.text, ...timed(w.time, before), ...(w.length && { duration_minutes: w.length }) }, when: w } : { date, row: { text } }
}
export const change = async (id, patch) => { const row = must(await table().update(patch).eq('id', id).select('id, remind_at, reminded_at').single()); return { ...patch, remind_at: row.remind_at, reminded_at: row.reminded_at } }
export const remove = async id => must(await table().delete().eq('id', id))

// Everything a to-do keeps when it goes to another day. The old one is put away.
const KEEPS = ['text', 'category', 'time_allocation', 'subtasks', 'notes', 'duration_minutes', 'effort', 'scheduled_time', 'remind_before', 'remind_tz', 'priority_level', 'goal_id', 'milestone_id', 'is_private', 'sort_order', 'weekly_task_ref_id', 'business_item_id', 'partner_assignment_id', 'from_nudge']
export async function moveTo(userId, todos, date) {
  const made = await addTodos(userId, date, todos.map(t => ({ ...Object.fromEntries(KEEPS.map(k => [k, t[k]])), carried_from: t.date })))
  await putAway(todos)
  return made
}
export const putAway = async todos => must(await table().update({ archived: true }).in('id', todos.map(t => t.id)))
export const keepForLater = async (userId, todos) => must(await supabase.from('task_backlog').insert(todos.map(t => ({ user_id: userId, text: t.text, category: t.category || 'Personal', goal_id: t.goal_id || null, source_date: t.date }))))

// Undo a move: the ones on the new day go, and the first ones come back.
export async function unmove(made, todos) {
  must(await table().update({ archived: false }).in('id', todos.map(t => t.id)))
  must(await table().delete().in('id', made.map(t => t.id)))
}
// Things put off to a day that hasn't come yet.
export const loadPutOff = async (userId, today) => must(await table().select('*').eq('user_id', userId).gt('date', today).lte('date', shiftDay(today, 14)).eq('complete', false).eq('archived', false).order('date')).filter(t => t.carried_from && t.carried_from < t.date)

// Not finished on an earlier day, and nobody has said what happens to it.
export const loadLeft = async (userId, today) => must(await table().select('*').eq('user_id', userId).lt('date', today).eq('complete', false).eq('archived', false).order('date', { ascending: false }))

// One thing at a time is the most important, so choosing one lets go of the last.
export async function makeMain(userId, date, id) {
  must(await table().update({ pinned: false }).eq('user_id', userId).eq('date', date).eq('pinned', true))
  if (id) await change(id, { pinned: true })
}

// Ticking a to-do that came from the week ticks it there too. Something you do
// several times a week only gets that day.
export async function tickWeek(todo, done) {
  const task = must(await supabase.from('weekly_tasks').select('*').eq('id', todo.weekly_task_ref_id).maybeSingle())
  if (!task) return
  const day = (parseISO(todo.date).getDay() + 6) % 7, others = doneDays(task).filter(d => d !== day), days = done ? [...others, day].sort() : others, many = target(task) > 1
  const complete = many ? days.length >= target(task) : done
  must(await supabase.from('weekly_tasks').update({ complete, outcome: complete ? null : task.outcome, completed_on: complete ? todo.date : null, ...(many ? { done_days: days } : {}) }).eq('id', task.id))
}

// ── Showing ──
export const inOrder = list => [...list].sort((a, b) => !!b.pinned - !!a.pinned || (a.scheduled_time || '~').localeCompare(b.scheduled_time || '~') || priorityRank(a.priority_level) - priorityRank(b.priority_level) || (a.created_at || '').localeCompare(b.created_at || ''))
export const lengthOf = m => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} hr${m % 60 ? ` ${m % 60} min` : ''}`)
export const shiftDay = (date, by) => format(addDays(parseISO(date), by), 'yyyy-MM-dd')
export function dayName(date, today = iso(new Date())) {
  if (date === today) return 'today'
  if (date === shiftDay(today, 1)) return 'tomorrow'
  if (date === shiftDay(today, -1)) return 'yesterday'
  return format(parseISO(date), Math.abs(parseISO(date) - parseISO(today)) < 6.5 * 864e5 ? 'EEEE' : 'EEEE d MMMM')
}
