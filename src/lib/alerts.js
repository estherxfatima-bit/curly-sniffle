import { supabase } from './supabase'

// Alerts from a person ask for an answer, so they're counted and pop up.
// Everything else is a reminder the app makes, and stays quiet.
const PEOPLE = ['nudge', 'task_assigned', 'business_task', 'business_comment']
export const isPerson = n => PEOPLE.includes(n.type)

export const REMINDERS = {
  business_morning: 'Business due today', reflection: 'Daily reflection', plan_tomorrow: 'Plan tomorrow', hydration_reminder: 'Hydration',
  streak_warning: 'Habit streaks', routine_reminder: 'Routines', goal_stalled: 'Stuck goals', review_reminder: 'Weekly review',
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
export async function sendNudge({ from, to, message, about, taskId, link, reply }) {
  const { data, error } = await supabase.from('comments').insert({ user_id: from, partner_id: to, task_id: taskId || null, content: message }).select('id').single()
  if (error) throw new Error("That didn't send. Check your connection and try again.")
  try {
    const { data: { session } } = await supabase.auth.getSession()
    const res = await fetch('/api/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` },
      body: JSON.stringify({ to_user_id: to, type: 'nudge', title: 'Nudge', body: message, about, reply, link: link || null, source_id: data.id }),
    })
    return { phone: res.ok && (await res.json()).pushSent > 0 }
  } catch { return { phone: false } } // it's saved, and shows when they open the app
}
