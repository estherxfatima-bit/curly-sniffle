import { addDays, format, startOfWeek } from 'date-fns'
import { supabase } from './supabase'
import { withNetworkRetry } from './network'

const day = d => format(d, 'yyyy-MM-dd')
const monday = d => day(startOfWeek(d, { weekStartsOn: 1 }))

// The lists a nudge can be about, and the task each one becomes when it's empty.
const LISTS = {
  today: { title: 'Make my to-do list for today', find: now => ['daily_todos', 'date', day(now)] },
  tomorrow: { title: 'Make my list for tomorrow', find: now => ['daily_todos', 'date', day(addDays(now, 1))] },
  week: { title: 'Make my weekly list', find: now => ['weekly_tasks', 'week_start', monday(now)] },
  next: { title: "Plan next week's list", find: now => ['weekly_tasks', 'week_start', monday(addDays(now, 7))] },
}
const TASKS = { '/': ['daily_todos', 'text'], '/weekly': ['weekly_tasks', 'specific_task'] }
export const nudgeKey = n => `${n.type}:${n.source_id}`

function listsFor(n) {
  if (n.type === 'nudge') return n.metadata?.reply ? [] : { today: ['today'], 'your weekly plan': ['week'] }[n.metadata?.about] || []
  return { todo_morning: ['today', 'week'], week_list: ['week'], review_reminder: ['week'], week_plan: ['next'], plan_tomorrow: ['tomorrow'] }[n.type] || []
}

function taskIn(link) {
  if (!link) return null
  const url = new URL(link, 'https://x'), id = url.searchParams.get('find')
  if (url.pathname.startsWith('/business') && url.searchParams.get('task')) return ['business_items', 'title', url.searchParams.get('task')]
  return id && TASKS[url.pathname] ? [...TASKS[url.pathname], id] : null
}

const must = ({ data, error }) => { if (error) throw error; return data }

// What a nudge is about: a task that exists, a list with nothing on it, or null.
export async function aboutNudge(n, userId, now = new Date()) {
  const task = taskIn(n.link)
  if (task) {
    const [table, title, id] = task
    let query = supabase.from(table).select('*').eq('id', id)
    if (table !== 'business_items') query = query.eq('user_id', userId)
    const row = must(await query.maybeSingle())
    return row && { task: { table, id, title: row[title], priority: row.priority_level, done: row.complete ?? row.done } }
  }
  const lists = listsFor(n)
  if (!lists.length) return null
  const added = must(await supabase.from('daily_todos').select('id').eq('user_id', userId).eq('from_nudge', nudgeKey(n)).eq('archived', false).limit(1))
  if (added.length) return { added: added[0].id }
  for (const name of lists) {
    // The morning reminder only talks about the week on Mondays.
    if (n.type === 'todo_morning' && name === 'week' && now.getDay() !== 1) continue
    const [table, column, value] = LISTS[name].find(now)
    const rows = must(await supabase.from(table).select('*').eq('user_id', userId).eq(column, value))
    if (!rows.some(r => !r.archived && !r.dismissed)) return { empty: LISTS[name].title }
  }
  return null
}

export async function addFromNudge(n, userId, { text, priority }) {
  const before = must(await supabase.from('daily_todos').select('id').eq('user_id', userId).eq('from_nudge', nudgeKey(n)).eq('archived', false).limit(1))
  if (before.length) return before[0].id
  const row = must(await withNetworkRetry(() => supabase.from('daily_todos').insert({
    user_id: userId, text, date: day(new Date()), category: 'Personal', complete: false, priority_level: priority || null, from_nudge: nudgeKey(n),
  }).select().single()))
  window.dispatchEvent(new CustomEvent('todos:refresh'))
  return row.id
}

export async function setTaskPriority({ table, id }, priority) {
  must(await supabase.from(table).update({ priority_level: priority || null }).eq('id', id).select('id').single())
  window.dispatchEvent(new CustomEvent(table === 'daily_todos' ? 'todos:refresh' : 'tasks:refresh'))
}
