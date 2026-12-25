import { createContext, createElement, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { format, startOfWeek, addDays } from 'date-fns'
import { supabase } from '../lib/supabase'
import { simulateHabit } from '../lib/habitUtils'
import { stalledDays, getQuarterFromDate } from '../lib/constants'
import { isPerson, isReminder } from '../lib/alerts'
import { useAuth } from './useAuth'
import { useStored } from './useStored'

// Always compare against UK clock so notifications fire at the right local time
// regardless of where the user's device is set.
function ukHour() {
  return parseInt(
    new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Europe/London' }).format(new Date()),
    10,
  )
}

async function generateNudgeNotifications(user) {
  const { data: comments } = await supabase
    .from('comments')
    .select('*')
    .eq('partner_id', user.id)
    .order('created_at', { ascending: false })
    .limit(20)
  if (!comments?.length) return

  // Collect unique sender IDs and task IDs to batch-fetch
  const senderIds = [...new Set(comments.map(c => c.user_id).filter(Boolean))]
  const taskIds   = [...new Set(comments.map(c => c.task_id).filter(Boolean))]

  const [profilesRes, tasksRes] = await Promise.all([
    senderIds.length
      ? supabase.from('profiles').select('id, display_name, email').in('id', senderIds)
      : { data: [] },
    taskIds.length
      ? supabase.from('weekly_tasks').select('id, specific_task').in('id', taskIds)
      : { data: [] },
  ])

  const profileMap = Object.fromEntries((profilesRes.data || []).map(p => [p.id, p]))
  const taskMap    = Object.fromEntries((tasksRes.data    || []).map(t => [t.id, t]))

  const rows = comments.map(c => {
    const profile  = profileMap[c.user_id]
    const senderName = profile?.display_name || profile?.email?.split('@')[0] || 'Your partner'
    const task = c.task_id ? taskMap[c.task_id] : null
    const context = c.about || (task ? `"${task.specific_task}"` : null)
    return {
      user_id: user.id,
      type: 'nudge',
      title: context ? `${senderName} nudged you about ${context}` : `${senderName} sent you a message`,
      body: c.content,
      link: c.link || (task ? `/weekly?find=${c.task_id}` : null),
      source_id: c.id,
      created_at: c.created_at,
      metadata: { sender_id: c.user_id, sender_name: senderName, about: c.about || task?.specific_task || null, plain: !context },
    }
  })
  await supabase.from('notifications').upsert(rows, { onConflict: 'user_id,type,source_id', ignoreDuplicates: true })
}

async function generateReflectionReminder(user) {
  const h = ukHour()
  if (h < 17) return
  const todayStr = format(new Date(), 'yyyy-MM-dd')
  const { data } = await supabase.from('daily_reflections').select('id').eq('user_id', user.id).eq('date', todayStr).maybeSingle()
  if (data) return
  await supabase.from('notifications').upsert([{
    user_id: user.id,
    type: 'reflection',
    title: 'Time for your daily reflection',
    body: "Rate your day, jot what went well, and set tomorrow's priorities.",
    link: '/?reflect=1',
    source_id: `${todayStr}:reflection`,
  }], { onConflict: 'user_id,type,source_id', ignoreDuplicates: true })
}

async function generateReviewReminder(user) {
  const now = new Date()
  if (now.getDay() !== 0) return // Sundays only
  const h = ukHour()
  if (h < 21) return // only after 9 pm UK time
  const weekStartStr = format(startOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd')

  // Check if they have any weekly tasks this week — if none, that counts as not planned
  const [reviewRes, taskRes] = await Promise.all([
    supabase.from('weekly_reviews').select('id, shipped, didnt_ship, ai_summary').eq('user_id', user.id).eq('week_start', weekStartStr).maybeSingle(),
    supabase.from('weekly_tasks').select('id').eq('user_id', user.id).eq('week_start', weekStartStr).limit(1),
  ])
  // A row with only an energy score (from the Goals page pulse) isn't a full review.
  const hasReview = !!(reviewRes.data && (reviewRes.data.shipped || reviewRes.data.didnt_ship || reviewRes.data.ai_summary))
  const hasTasks = !!(taskRes.data?.length)
  if (hasReview && hasTasks) return

  await supabase.from('notifications').upsert([{
    user_id: user.id,
    type: 'review_reminder',
    title: hasTasks ? 'Look back on your week' : 'Your week has no plan yet',
    body: hasTasks
      ? "You haven't looked back on this week yet."
      : "You haven't added any tasks to this week's plan.",
    link: hasTasks ? '/weekly?review=1' : '/weekly',
    source_id: `${weekStartStr}:sunday21`,
  }], { onConflict: 'user_id,type,source_id', ignoreDuplicates: true })
}

async function generatePlanTomorrowReminder(user) {
  const h = ukHour()
  if (h < 18) return // only from 6 pm onwards
  const tomorrowStr = format(addDays(new Date(), 1), 'yyyy-MM-dd')
  const { data } = await supabase
    .from('daily_todos')
    .select('id')
    .eq('user_id', user.id)
    .eq('date', tomorrowStr)
    .eq('archived', false)
    .limit(3)
  if ((data?.length ?? 0) >= 2) return
  await supabase.from('notifications').upsert([{
    user_id: user.id,
    type: 'plan_tomorrow',
    title: 'Plan your tomorrow',
    body: (data?.length ?? 0) === 0
      ? "You have nothing planned for tomorrow yet."
      : "You only have 1 task planned for tomorrow — add a couple more.",
    link: '/',
    source_id: `${tomorrowStr}:plan`,
  }], { onConflict: 'user_id,type,source_id', ignoreDuplicates: true })
}

async function generateStreakWarnings(user) {
  const today = new Date()
  const todayStr = format(today, 'yyyy-MM-dd')

  const [habitsRes, logsRes] = await Promise.all([
    supabase.from('habits').select('*').eq('user_id', user.id),
    supabase.from('habit_logs').select('habit_id, log_date').eq('user_id', user.id),
  ])
  const habits = habitsRes.data || []
  const logs = logsRes.data || []
  if (!habits.length) return

  const rows = []
  for (const h of habits) {
    const logSet = new Set(logs.filter(l => l.habit_id === h.id).map(l => l.log_date))
    const sim = simulateHabit(h, logSet, today)
    if (sim.pending && sim.streak >= 3) {
      rows.push({
        user_id: user.id,
        type: 'streak_warning',
        title: `${h.name} streak at risk`,
        body: `You have a ${sim.streak}-day streak — log it today to keep it going.`,
        link: '/habits',
        source_id: `${h.id}:${todayStr}`,
      })
    }
  }
  if (rows.length) {
    await supabase.from('notifications').upsert(rows, { onConflict: 'user_id,type,source_id', ignoreDuplicates: true })
  }
}

async function generateRoutineReminders(user) {
  const { data: routines } = await supabase.from('wellness_routines').select('*').eq('user_id', user.id)
  if (!routines?.length) return

  const todayStr = format(new Date(), 'yyyy-MM-dd')
  const today = new Date()
  const rows = []
  for (const r of routines) {
    if (!r.last_done_date) continue
    const last = new Date(`${r.last_done_date}T00:00:00`)
    const intervalDays = r.frequency_unit === 'weeks' ? r.frequency_value * 7
      : r.frequency_unit === 'months' ? r.frequency_value * 30
      : r.frequency_value
    const due = new Date(last)
    due.setDate(due.getDate() + intervalDays)
    const daysUntilDue = Math.ceil((due - today) / (1000 * 60 * 60 * 24))
    if (daysUntilDue > r.remind_days_before) continue

    rows.push({
      user_id: user.id,
      type: 'routine_reminder',
      source_id: r.id,
      title: daysUntilDue < 0 ? `${r.name} is overdue` : `${r.name} is due soon`,
      body: daysUntilDue < 0
        ? `Overdue by ${Math.abs(daysUntilDue)} day${Math.abs(daysUntilDue) === 1 ? '' : 's'}.`
        : `Due in ${daysUntilDue} day${daysUntilDue === 1 ? '' : 's'}.`,
      link: '/wellness?tab=routines',
    })
  }
  if (rows.length) {
    await supabase.from('notifications').upsert(rows, { onConflict: 'user_id,type,source_id', ignoreDuplicates: true })
  }
}

async function generateHydrationReminder(user) {
  const { data: prefs } = await supabase.from('user_preferences').select('hydration_reminder_time').eq('user_id', user.id).maybeSingle()
  const reminderTime = prefs?.hydration_reminder_time || '13:00'
  const [rh, rm] = reminderTime.split(':').map(Number)
  const now = new Date()
  if (now.getHours() * 60 + now.getMinutes() < rh * 60 + rm) return

  const todayStr = format(now, 'yyyy-MM-dd')
  const { data: log } = await supabase.from('wellness_logs').select('hydration_ml').eq('user_id', user.id).eq('log_date', todayStr).maybeSingle()
  const total = log?.hydration_ml || 0
  const HYDRATION_GOAL = 2500
  if (total >= HYDRATION_GOAL * 0.5) return

  await supabase.from('notifications').upsert([{
    user_id: user.id,
    type: 'hydration_reminder',
    source_id: todayStr,
    title: "You're behind on hydration today",
    body: `Only ${total}ml logged so far — aim for ${HYDRATION_GOAL}ml.`,
    link: '/wellness?tab=hydration',
  }], { onConflict: 'user_id,type,source_id', ignoreDuplicates: true })
}

// Flags this quarter's goals that haven't moved for STALL_DAYS, once a week per goal.
async function generateStallAlerts(user) {
  const now = new Date()
  const year = now.getFullYear()
  const quarter = getQuarterFromDate(now)
  const { data: goals } = await supabase
    .from('goals')
    .select('id, primary_goal, quarter, year, tracking_type, metric_current, metric_target, minimum_action, last_progress_at, updated_at, created_at')
    .eq('user_id', user.id).eq('year', year).eq('quarter', quarter)
  if (!goals?.length) return
  const { data: ms } = await supabase
    .from('milestones').select('goal_id, complete')
    .eq('user_id', user.id).in('goal_id', goals.map(g => g.id))

  const weekStartStr = format(startOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd')
  const rows = []
  for (const g of goals) {
    const own = (ms || []).filter(m => m.goal_id === g.id)
    const target = Number(g.metric_target ?? 0)
    const pct = g.tracking_type === 'metric'
      ? (target > 0 ? Math.round((Number(g.metric_current ?? 0) / target) * 100) : 0)
      : (own.length ? Math.round((own.filter(m => m.complete).length / own.length) * 100) : 0)
    const days = stalledDays(g, pct, now)
    if (days == null) continue
    const weeks = Math.floor(days / 7)
    rows.push({
      user_id: user.id,
      type: 'goal_stalled',
      title: `“${g.primary_goal}” hasn’t moved in ${weeks} week${weeks === 1 ? '' : 's'}`,
      body: g.minimum_action
        ? `Do the low-energy minimum this week: ${g.minimum_action}`
        : 'Pick the smallest next step and do it this week — or decide to drop it.',
      link: '/goals',
      source_id: `${g.id}:${weekStartStr}`,
    })
  }
  if (rows.length) {
    await supabase.from('notifications').upsert(rows, { onConflict: 'user_id,type,source_id', ignoreDuplicates: true })
  }
}

// Reminders people can switch off, by the kind of alert each one makes.
const MAKERS = {
  reflection: generateReflectionReminder, review_reminder: generateReviewReminder, plan_tomorrow: generatePlanTomorrowReminder,
  streak_warning: generateStreakWarnings, routine_reminder: generateRoutineReminders, hydration_reminder: generateHydrationReminder, goal_stalled: generateStallAlerts,
}
const EVERY = 45 * 1000
const LATER = 3 * 60 * 60 * 1000
const POP_FOR = 7 * 24 * 60 * 60 * 1000 // older alerts stay in the list and don't pop up
function showCount(count) {
  document.title = count ? `(${count}) Life OS` : 'Life OS'
  if (count) navigator.setAppBadge?.(count).catch(() => {})
  else navigator.clearAppBadge?.().catch(() => {})
}
function putOff(later, id) {
  const now = Date.now()
  return { ...Object.fromEntries(Object.entries(later || {}).filter(([, until]) => until > now)), [id]: now + LATER }
}
const Alerts = createContext(null)
export const useNotifications = () => useContext(Alerts)

export function NotificationsProvider({ children }) {
  const { user } = useAuth()
  const [list, setList] = useState([])
  const [panel, setPanel] = useState(false)
  const [now, setNow] = useState(() => Date.now())
  const choices = useStored(user.id, 'alerts')
  const kept = choices.value?.[0] || { muted: [], later: {} }
  const made = useRef(false)

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('notifications').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(80)
    if (!error) { setList(data); setNow(Date.now()) }
  }, [user.id])

  // Make today's reminders once, leaving out the ones switched off.
  const ready = choices.value !== undefined || choices.failed
  useEffect(() => {
    if (!ready || made.current) return
    made.current = true
    const off = kept.muted
    Promise.allSettled([generateNudgeNotifications(user), ...Object.entries(MAKERS).filter(([type]) => !off.includes(type)).map(([, make]) => make(user))]).then(load)
  }, [ready, user, load, kept.muted])

  // Look again often, when the app comes back into view, and when a phone alert lands.
  useEffect(() => {
    const look = () => { if (document.visibilityState === 'visible') load() }
    const landed = e => { if (e.data?.type === 'alerts') load() }
    look()
    const timer = setInterval(look, EVERY)
    document.addEventListener('visibilitychange', look)
    navigator.serviceWorker?.addEventListener('message', landed)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', look); navigator.serviceWorker?.removeEventListener('message', landed) }
  }, [load])

  const people = list.filter(isPerson)
  const today = new Date(now).toDateString()
  const reminders = list.filter(n => isReminder(n) && !n.read && !kept.muted.includes(n.type) && new Date(n.created_at).toDateString() === today)
  const waiting = people.filter(n => !n.read)
  const popping = waiting.filter(n => now - new Date(n.created_at) < POP_FOR && !((kept.later?.[n.id] || 0) > now)).reverse()
  const count = waiting.length

  useEffect(() => { showCount(count) }, [count])

  const read = useCallback(async ids => {
    if (!ids.length) return
    const { error } = await supabase.from('notifications').update({ read: true }).in('id', ids)
    if (error) throw new Error("That didn't save. Check your connection and try again.")
    setList(l => l.map(n => ids.includes(n.id) ? { ...n, read: true } : n))
  }, [])
  const later = id => choices.save([{ ...kept, id: 'alerts', later: putOff(kept.later, id) }])
  const share = (id, on) => choices.save([{ ...kept, id: 'alerts', share: on ? [...(kept.share || []), id] : (kept.share || []).filter(x => x !== id) }])
  const mute = (type, off) => choices.save([{ ...kept, id: 'alerts', muted: off ? [...kept.muted, type] : kept.muted.filter(t => t !== type) }])

  return createElement(Alerts.Provider, { value: { list, share, sharing: kept.share || [], people, reminders, popping, count, muted: kept.muted, canChoose: choices.value !== undefined, panel, setPanel, read, later, mute, load } }, children)
}
