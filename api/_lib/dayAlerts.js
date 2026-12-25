// Phone alerts for your own to-dos each morning, and for planning on Sundays.
// Only for people who have turned phone alerts on, and only the kinds they
// haven't switched off in Notifications.
import { supabaseAdmin } from './db.js'
import { sendPushToSubscriptions } from './webpush.js'

const londonDay = (d = new Date()) => d.toLocaleDateString('en-CA', { timeZone: 'Europe/London' })
const plus = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10)
const weekday = day => (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7 // 0 is Monday
const some = (list, name) => list.slice(0, 3).map(name).join('; ') + (list.length > 3 ? `; and ${list.length - 3} more` : '')

// Which reminders someone has switched off.
export async function switchedOff(userId) {
  const { data } = await supabaseAdmin.from('dashboard_layout').select('card_order').eq('user_id', userId).eq('view', 'alerts').maybeSingle()
  return data?.card_order?.[0]?.muted || []
}

async function peopleWithPhones() {
  const { data, error } = await supabaseAdmin.from('push_subscriptions').select('user_id')
  if (error) throw new Error(error.message)
  return [...new Set((data || []).map(s => s.user_id))]
}

// One a day even if the job runs twice: a second insert is ignored and returns nothing.
async function send(userId, type, day, { title, body, link }) {
  const { data: made, error } = await supabaseAdmin.from('notifications')
    .upsert([{ user_id: userId, type, title, body, link, source_id: `${type}:${day}` }], { onConflict: 'user_id,type,source_id', ignoreDuplicates: true }).select('id')
  if (error) throw new Error(error.message)
  if (!made?.length) return 0
  await sendPushToSubscriptions(supabaseAdmin, userId, { title, body, url: link, tag: type })
  return 1
}

export function morningTodos(todos, week, today) {
  const now = todos.filter(t => t.date === today), left = todos.filter(t => t.date < today)
  const lines = []
  if (now.length) lines.push(some(now, t => t.text))
  if (left.length) lines.push(`${left.length} left from yesterday${now.length ? '' : `: ${some(left, t => t.text)}`}`)
  if (weekday(today) === 0) lines.push(week.length ? `This week: ${some(week, t => t.specific_task)}` : "Nothing planned for this week yet.")
  if (!lines.length) return null
  const n = now.length
  return { title: n ? `${n} to-do${n === 1 ? '' : 's'} today` : left.length ? 'Still on your list' : 'Your week', body: lines.join('\n'), link: n || left.length ? '/' : '/weekly' }
}

async function each(type, work) {
  let sent = 0
  for (const id of await peopleWithPhones()) {
    try { if (!(await switchedOff(id)).includes(type)) sent += await work(id) } catch (e) { console.error(`[${type}]`, e.message) }
  }
  return { sent }
}

export const runTodoMorning = (today = londonDay()) => each('todo_morning', async id => {
  const [todos, week] = await Promise.all([
    supabaseAdmin.from('daily_todos').select('text, date').eq('user_id', id).eq('complete', false).eq('archived', false).in('date', [plus(today, -1), today]).order('created_at'),
    supabaseAdmin.from('weekly_tasks').select('specific_task').eq('user_id', id).eq('week_start', plus(today, -weekday(today))).eq('complete', false).order('created_at'),
  ])
  if (todos.error || week.error) throw new Error((todos.error || week.error).message)
  const alert = morningTodos(todos.data || [], week.data || [], today)
  return alert ? send(id, 'todo_morning', today, alert) : 0
})

export const runWeekPlan = (today = londonDay()) => each('week_plan', async id => {
  const monday = plus(today, -weekday(today))
  const { data, error } = await supabaseAdmin.from('weekly_tasks').select('complete, week_start').eq('user_id', id).in('week_start', [monday, plus(monday, 7)])
  if (error) throw new Error(error.message)
  const mine = data || [], done = mine.filter(t => t.week_start === monday && t.complete).length, open = mine.filter(t => t.week_start === monday && !t.complete).length
  const next = mine.filter(t => t.week_start !== monday).length
  const lines = [done || open ? `This week: ${done} finished, ${open} left.` : null, next ? `Next week has ${next} planned so far.` : 'Nothing planned for next week yet.']
  return send(id, 'week_plan', today, { title: 'Plan your week', body: lines.filter(Boolean).join('\n'), link: '/weekly' })
})
