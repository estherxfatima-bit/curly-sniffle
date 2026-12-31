// Phone alerts that keep you to your own list: each morning, each evening, the
// weekly list on Wednesdays and Fridays, and planning on Sundays.
// Only for people who have turned phone alerts on, and only the kinds they
// haven't switched off in Notifications.
import { supabaseAdmin } from './db.js'
import { sendPushToSubscriptions } from './webpush.js'
import { isExpectedDay, simulateHabit } from '../../src/lib/habitUtils.js'

export const londonDay = (d = new Date()) => d.toLocaleDateString('en-CA', { timeZone: 'Europe/London' })
export const plus = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10)
export const weekday = day => (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7 // 0 is Monday
export const some = (list, name) => list.slice(0, 3).map(name).join('; ') + (list.length > 3 ? `; and ${list.length - 3} more` : '')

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
export async function send(userId, type, day, { title, body, link }) {
  const { data: made, error } = await supabaseAdmin.from('notifications')
    .upsert([{ user_id: userId, type, title, body, link, source_id: `${type}:${day}` }], { onConflict: 'user_id,type,source_id', ignoreDuplicates: true }).select('id')
  if (error) throw new Error(error.message)
  if (!made?.length) return 0
  await sendPushToSubscriptions(supabaseAdmin, userId, { title, body, url: link, tag: type })
  return 1
}

const names = habits => some(habits, h => h.name)
export const s1 = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

// The habits still to do today, each with its streak. Times-a-week habits only
// count once there are no spare days left to fit them in.
export function habitsLeft(habits, logs, today) {
  const day = new Date(`${today}T12:00:00Z`)
  return habits.map(h => {
    const done = new Set(logs.filter(l => l.habit_id === h.id).map(l => l.log_date))
    if (done.has(today) || !isExpectedDay(h, day)) return null
    if (h.frequency_type === 'times_per_week') {
      const monday = plus(today, -weekday(today)), week = [...done].filter(d => d >= monday).length
      if ((h.frequency_count || 1) - week < 7 - weekday(today)) return null
    }
    return { ...h, streak: h.frequency_type === 'times_per_week' ? 0 : simulateHabit(h, done, day).streak }
  }).filter(Boolean)
}

// off is what this person has switched off.
export function morningText({ todos, week, planned, habits }, today, off = []) {
  const lines = []
  let title = 'Your day', link = '/'
  if (!off.includes('todo_morning')) {
    const now = todos.filter(t => t.date === today), left = todos.filter(t => t.date < today)
    if (now.length) { title = `${s1(now.length, 'to-do')} today`; lines.push(some(now, t => t.text)) }
    if (left.length) lines.push(`${left.length} left from yesterday${now.length ? '' : `: ${some(left, t => t.text)}`}`)
    if (!now.length && !left.length) { title = 'Your list is empty'; link = `/?nudge=todo_morning:${today}`; lines.push('What are you getting done today?') }
    if (weekday(today) === 0 && !week.length && !planned) link = `/?nudge=todo_morning:${today}`
    if (weekday(today) === 0) lines.push(week.length ? `This week: ${some(week, t => t.specific_task)}` : planned ? 'Everything on this week\'s list is done.' : 'Nothing planned for this week yet.')
  }
  const mine = habits.filter(h => h.time_of_day === 'am')
  if (!off.includes('habits_morning') && mine.length) {
    if (!lines.length) { title = 'Morning habits'; link = '/habits' }
    lines.push(`${lines.length ? 'Morning habits: ' : ''}${names(mine)}`)
  }
  return lines.length ? { title, body: lines.join('\n'), link } : null
}

export function eveningText({ todos, habits }, today) {
  const open = todos.filter(t => t.date === today), lines = []
  if (open.length) lines.push(`${s1(open.length, 'to-do')}: ${some(open, t => t.text)}`)
  if (habits.length) lines.push(`${s1(habits.length, 'habit')}: ${names(habits)}`)
  if (!lines.length) return null
  const best = [...habits].sort((a, b) => b.streak - a.streak)[0]
  if (best?.streak >= 3) lines.push(`${best.name} is on a ${best.streak}-day streak. Don't lose it.`)
  return { title: 'Still to do today', body: lines.join('\n'), link: open.length ? '/' : '/habits' }
}

export async function each(type, work) {
  let sent = 0
  for (const id of await peopleWithPhones()) {
    try { sent += await work(id, await switchedOff(id)) } catch (e) { console.error(`[${type}]`, e.message) }
  }
  return { sent }
}

export async function dayOf(id, today) {
  const results = await Promise.all([
    supabaseAdmin.from('daily_todos').select('text, date').eq('user_id', id).eq('complete', false).eq('archived', false).in('date', [plus(today, -1), today]).order('created_at'),
    supabaseAdmin.from('weekly_tasks').select('*').eq('user_id', id).eq('week_start', plus(today, -weekday(today))).order('created_at'),
    supabaseAdmin.from('habits').select('*').eq('user_id', id).eq('resting', false).order('created_at'),
    supabaseAdmin.from('habit_logs').select('habit_id, log_date').eq('user_id', id).gte('log_date', plus(today, -400)).order('log_date', { ascending: false }).limit(1000),
  ])
  const failed = results.find(r => r.error)
  if (failed) throw new Error(failed.error.message)
  const [todos, week, habits, logs] = results.map(r => r.data || [])
  const live = week.filter(t => !t.dismissed && !t.archived)
  return { todos, planned: live.length, finished: live.filter(t => t.complete).length, week: live.filter(t => !t.complete && !t.outcome), habits: habitsLeft(habits, logs, today) }
}

export const runDayMorning = (today = londonDay()) => each('morning', async (id, off) => {
  if (off.includes('todo_morning') && off.includes('habits_morning')) return 0
  const alert = morningText(await dayOf(id, today), today, off)
  return alert ? send(id, 'todo_morning', today, alert) : 0
})

// 7pm: what's left today, and on Wednesdays and Fridays what's left this week.
export const runEvening = (today = londonDay()) => each('evening', async (id, off) => {
  const day = await dayOf(id, today), left = eveningText(day, today)
  let sent = left && !off.includes('evening_check') ? await send(id, 'evening_check', today, left) : 0
  if ([2, 4].includes(weekday(today)) && !off.includes('week_list')) {
    if (day.week.length) sent += await send(id, 'week_list', today, { title: `${day.week.length} left on your weekly list`, body: `${some(day.week, t => t.specific_task)}\n${day.finished} of ${day.planned} done.`, link: '/weekly' })
    else if (!day.planned && weekday(today) === 2) sent += await send(id, 'week_list', today, { title: 'Your weekly list is empty', body: "It's Wednesday. What still needs to happen this week?", link: `/?nudge=week_list:${today}` })
  }
  return sent
})

export const runWeekPlan = (today = londonDay()) => each('week_plan', async (id, off) => {
  if (off.includes('week_plan')) return 0
  const monday = plus(today, -weekday(today))
  const { data, error } = await supabaseAdmin.from('weekly_tasks').select('*').eq('user_id', id).in('week_start', [monday, plus(monday, 7)])
  if (error) throw new Error(error.message)
  const mine = (data || []).filter(t => !t.archived && !t.dismissed), done = mine.filter(t => t.week_start === monday && t.complete).length, open = mine.filter(t => t.week_start === monday && !t.complete).length
  const unsaid = mine.filter(t => t.week_start === monday && !t.complete && !t.outcome).length
  const next = mine.filter(t => t.week_start !== monday).length
  const lines = [done || open ? `This week: ${done} finished, ${open} not finished.` : null, unsaid ? `${unsaid === 1 ? 'One still needs' : `${unsaid} still need`} an answer: how did it go?` : null, next ? `Next week has ${next} planned so far.` : 'Nothing planned for next week yet.']
  return send(id, 'week_plan', today, { title: unsaid ? 'Look back on your week' : 'Plan your week', body: lines.filter(Boolean).join('\n'), link: unsaid ? '/weekly?review=1' : next ? '/weekly' : `/?nudge=week_plan:${today}` })
})
