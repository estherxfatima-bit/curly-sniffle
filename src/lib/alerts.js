import { supabase } from './supabase'

// Alerts from a person ask for an answer, so they're counted and pop up.
// Everything else is a reminder the app makes, and stays quiet.
const PEOPLE = ['nudge', 'task_assigned', 'business_task', 'business_comment']
export const isPerson = n => PEOPLE.includes(n.type)

export const REMINDERS = {
  todo_morning: 'Morning: your to-dos', habits_morning: 'Morning: your habits', evening_check: "Evening: what's still to do", week_list: 'Weekly list, Wednesdays and Fridays', week_plan: 'Plan your week, Sundays', business_morning: 'Business due today', reflection: 'Daily reflection', plan_tomorrow: 'Plan tomorrow', hydration_reminder: 'Hydration',
  streak_warning: 'Habit streaks', routine_reminder: 'Routines', goal_stalled: 'Stuck goals', money_log: 'Spending not logged', money_due: 'Bills and payments due', money_wait: 'When your 48 hours are up', money_check: 'Monthly balance check', partner_day: "How each other's day went", review_reminder: 'Weekly review',
}
export const isReminder = n => n.type in REMINDERS

// A real alert to your own phone and computer. Returns how many devices it was sent to.
export async function sendTest(userId) {
  const { data: { session } } = await supabase.auth.getSession()
  const res = await fetch('/api/notify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` },
    body: JSON.stringify({ to_user_id: userId, type: 'test', title: 'Life OS alerts are working', body: 'This is what a nudge will look like.', link: '/', source_id: `test:${crypto.randomUUID()}` }),
  })
  if (!res.ok) throw new Error('failed')
  return (await res.json()).pushSent || 0
}

// Saves the nudge, then sends it to their phone. phone says whether it got there.
export async function sendNudge({ from, to, message, about, taskId, link, reply, replyTo, plain }) {
  const { data, error } = await supabase.from('comments').insert({ user_id: from, partner_id: to, task_id: taskId || null, content: message, about: about || null, link: link || null }).select('id').single()
  if (error) throw new Error("That didn't send. Check your connection and try again.")
  window.dispatchEvent(new CustomEvent('partners:refresh'))
  try {
    const { data: { session } } = await supabase.auth.getSession()
    const res = await fetch('/api/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` },
      body: JSON.stringify({ to_user_id: to, type: 'nudge', title: 'Nudge', body: message, about, reply, plain, reply_to: replyTo, link: link || null, source_id: data.id }),
    })
    return { phone: res.ok && (await res.json()).pushSent > 0 }
  } catch { return { phone: false } } // it's saved, and shows when they open the app
}

// What you said that a reply is answering. New replies carry it. For older ones
// it's the last thing you sent that person before they wrote back.
export async function whatYouSaid(n) {
  const { sender_id, reply, quote } = n.metadata || {}
  if (!reply || quote || !sender_id) return quote || null
  const { data } = await supabase.from('comments').select('content').eq('user_id', n.user_id).eq('partner_id', sender_id).lt('created_at', n.created_at).order('created_at', { ascending: false }).limit(1)
  return data?.[0]?.content || null
}
