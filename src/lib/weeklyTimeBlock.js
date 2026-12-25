import { format } from 'date-fns'
import { supabase } from './supabase'
import { DAY_LABELS } from './constants'
import { createCalendarEvent } from './googleCalendar'
import { dateAndMinutesToISO, minutesToTimeString, toMinutes } from './timeBlocking'
import { byPriority, plannedDays } from './weekly'

const WORK_AREA = 'Work (9–5)'
const USUAL = { working_hours_start: '09:00', working_hours_end: '19:00', work_days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'], allow_personal_overlap: false, overlap_days: [], overlap_hours: [] }

// Gives each of today's unfinished tasks a half hour between 6am and 10pm,
// outside work hours unless it's a work task, and puts it on Google Calendar.
// Returns what changed: [{ id, scheduled_time, google_event_id? }].
export async function timeBlockDay({ tasks, session, userId }) {
  const { data } = await supabase.from('user_preferences')
    .select('working_hours_start, working_hours_end, work_days, allow_personal_overlap, overlap_days, overlap_hours').eq('user_id', userId).maybeSingle()
  const prefs = data || USUAL
  const now = new Date()
  const todayIdx = (now.getDay() + 6) % 7 // 0=Mon..6=Sun
  const todayLabel = DAY_LABELS[todayIdx]
  const todayStr = format(now, 'yyyy-MM-dd')

  const candidates = tasks
    .filter(t => !t.complete && !t.scheduled_time && !t.dismissed && (!plannedDays(t).length || plannedDays(t).includes(todayIdx)))
    .sort(byPriority)

  if (!candidates.length) return []

  const workStart = toMinutes(prefs.working_hours_start, 9 * 60)
  const workEnd = toMinutes(prefs.working_hours_end, 19 * 60)
  const isWorkDay = (prefs.work_days || []).includes(todayLabel)
  const overlapAllowedToday = prefs.allow_personal_overlap && (prefs.overlap_days || []).includes(todayLabel)
  const overlapRanges = (prefs.overlap_hours || []).map(r => ({ start: toMinutes(r.start, 0), end: toMinutes(r.end, 0) }))

  function slotIsWorkBlocked(slotStart, slotEnd, area) {
    if (area === WORK_AREA) return false
    if (!isWorkDay) return false
    const withinWorkHours = slotStart < workEnd && slotEnd > workStart
    if (!withinWorkHours) return false
    if (prefs.allow_personal_overlap && overlapAllowedToday) {
      const withinOverlapRange = overlapRanges.some(r => slotStart >= r.start && slotEnd <= r.end)
      if (withinOverlapRange) return false
    }
    return true
  }

  const SLOT = 30
  const DAY_START = 6 * 60
  const DAY_END = 22 * 60
  const taken = new Set(
    tasks.filter(t => t.scheduled_time).map(t => toMinutes(t.scheduled_time, 0))
  )

  const updates = []
  for (const task of candidates) {
    let placed = false
    for (let slot = DAY_START; slot + SLOT <= DAY_END; slot += SLOT) {
      if (taken.has(slot)) continue
      if (slotIsWorkBlocked(slot, slot + SLOT, task.area)) continue
      taken.add(slot)
      updates.push({ id: task.id, scheduled_time: minutesToTimeString(slot) })
      placed = true
      break
    }
    if (!placed) continue
  }

  // Create a matching Google Calendar event for each slot (best-effort —
  // a failure here shouldn't stop the local schedule from being saved).
  if (session?.access_token) {
    for (const u of updates) {
      const task = candidates.find(t => t.id === u.id)
      const startMin = toMinutes(u.scheduled_time, 0)
      const result = await createCalendarEvent(session, {
        summary: task?.specific_task || task?.action || 'Time-blocked task',
        description: 'Auto-scheduled by Life OS — Time-block my day',
        start: dateAndMinutesToISO(todayStr, startMin),
        end: dateAndMinutesToISO(todayStr, startMin + SLOT),
      })
      if (result?.id) {
        u.google_event_id = result.id
      } else {
        console.error('[weekly] timeBlockMyDay: failed to create Google Calendar event', result?.error, { task, slot: u })
      }
    }
  } else {
    console.error('[weekly] timeBlockMyDay: no Google session — skipping calendar event creation', updates)
  }

  for (const { id, ...patch } of updates) {
    const { error } = await supabase.from('weekly_tasks').update(patch).eq('id', id)
    if (error) throw error
  }
  // The calendar card listens for this.
  window.dispatchEvent(new CustomEvent('calendar:refresh'))
  return updates
}
