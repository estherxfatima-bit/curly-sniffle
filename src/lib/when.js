// Finds a time typed in a title, like "ask Maya her next date 2pm", and takes it out.
import { addDays, format, parseISO } from 'date-fns'

const pad = n => String(n).padStart(2, '0')
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const CLOCK = /(?:^|\s|,)(?:at\s+|@\s*|by\s+)?(\d{1,2})(?:[:.]([0-5]\d))?\s*(am|pm)\b/i // 2pm, 2.30pm, at 2:30 pm
const PLAIN = /(?:^|\s|,)(?:at\s+|@\s*)?([01]?\d|2[0-3]):([0-5]\d)(?!\d)/i // 14:00
const AT = /\s(?:at|@)\s*(\d{1,2})(?:[:.]([0-5]\d))?\s*$/i // "at 2" at the end
const RANGE = /(?:^|\s|,)(?:from\s+)?(\d{1,2})(?:[:.]([0-5]\d))?\s*(am|pm)?\s*(?:-|–|to)\s*(\d{1,2})(?:[:.]([0-5]\d))?\s*(am|pm)\b/i // 2-4pm
const NOON = /(?:^|\s|,)(?:at\s+)?(noon|midday)\b/i
const to24 = (h, half) => (half === 'pm' ? (h % 12) + 12 : half === 'am' ? h % 12 : h)

function clock(text) {
  let m = text.match(RANGE)
  if (m && +m[1] >= 1 && +m[1] <= 12 && +m[4] >= 1 && +m[4] <= 12) {
    const end = to24(+m[4], m[6].toLowerCase()) * 60 + +(m[5] || 0)
    let start = to24(+m[1], (m[3] || m[6]).toLowerCase()) * 60 + +(m[2] || 0)
    if (!m[3] && start >= end) start = to24(+m[1], m[6].toLowerCase() === 'pm' ? 'am' : 'pm') * 60 + +(m[2] || 0) // 11-1pm
    if (end > start) return { m, h: Math.floor(start / 60), min: start % 60, length: end - start }
  }
  m = text.match(CLOCK)
  if (m && +m[1] >= 1 && +m[1] <= 12) return { m, h: to24(+m[1], m[3].toLowerCase()), min: +(m[2] || 0) }
  m = text.match(PLAIN)
  if (m) return { m, h: +m[1], min: +m[2] }
  m = text.match(NOON)
  if (m) return { m, h: 12, min: 0 }
  m = text.match(AT) // daytime is the likely one: "at 2" is the afternoon, "at 9" the morning
  if (m && +m[1] >= 1 && +m[1] <= 12) return { m, h: +m[1] <= 7 ? +m[1] + 12 : +m[1], min: +(m[2] || 0) }
  return null
}

// date is the day it's being added to. A day beside the time moves it: "tomorrow 2pm", "Friday at 3pm".
export function readWhen(text, date, { days = true } = {}) {
  const c = clock(text)
  if (!c) return null
  let rest = `${text.slice(0, c.m.index)} ${text.slice(c.m.index + c.m[0].length)}`, on = date
  const now = format(new Date(), 'yyyy-MM-dd'), d = days && rest.match(/(?:^|\s)(?:on\s+|this\s+)?(today|tonight|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\s*$/i)
  if (d) {
    const w = d[1].toLowerCase(), from = parseISO(now)
    on = w === 'today' || w === 'tonight' ? now : w === 'tomorrow' ? format(addDays(from, 1), 'yyyy-MM-dd') : format(addDays(from, (DAYS.indexOf(w) - from.getDay() + 7) % 7), 'yyyy-MM-dd')
    rest = rest.slice(0, d.index)
  }
  rest = rest.replace(/\s+/g, ' ').replace(/^[\s,:–-]+|[\s,:–-]+$/g, '').trim()
  return rest ? { text: rest, time: `${pad(c.h)}:${pad(c.min)}`, date: on, length: c.length || null } : null
}

// 14:00 as 2pm, 14:30 as 2:30pm.
export function sayTime(t) { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}${m ? `:${pad(m)}` : ''}${h < 12 ? 'am' : 'pm'}` }
export const BEFORE = [[0, 'at the time'], [5, '5 minutes before'], [15, '15 minutes before'], [30, '30 minutes before'], [60, 'an hour before'], [1440, 'the day before']]
export const USUAL = 5
export const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone } catch { return null } }
// What's saved with a to-do for a time and, if wanted, a reminder.
export const timed = (time, before = USUAL) => ({ scheduled_time: time, ...(before == null ? {} : { remind_before: before, remind_tz: zone() }) })
// An hour from now, if that's still today.
export function inAnHour(now = new Date()) { const t = new Date(now.getTime() + 36e5); return format(t, 'yyyy-MM-dd') === format(now, 'yyyy-MM-dd') ? format(t, 'HH:mm') : null }
