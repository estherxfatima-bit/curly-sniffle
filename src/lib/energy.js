// What a day's energy changes. Nothing here moves, edits or deletes anything:
// it only says what to show first.
export const LEVELS = [['low', 'Low'], ['normal', 'Normal'], ['up', 'Up for it']]
export const LEVEL_SAYS = { low: 'Low energy', normal: 'Normal energy', up: 'Up for it' }

// A guess from the first words, for the many to-dos with no time on them.
const QUICK = /^(reply|respond|e-?mail|text|message|whatsapp|dm|call|ring|phone|order|re-?order|book|pay|send|buy|get|post|check|confirm|cancel|renew|chase|ask|remind|return|add|upload|download|print|sign|charge|water|take|pick up|drop off|collect|put|update|share|top up|log|look at|look into)\b/i
const BIG = /\b(edit|film|shoot|deep clean|clean|write|rewrite|build|design|redesign|plan|finish|create|make|organise|organize|sort out|research|apply|application|deck|presentation|tidy|declutter|pack|paint|study|revise|strategy|report|portfolio|website|invoice run|accounts|tax)\b/i

export const SIZES = [['easy', 'Easy'], ['medium', 'Medium'], ['big', 'Big']]

// What you've set always wins. Without it, the time it takes, then the words.
export function sizeOf(t) {
  if (t.effort) return t.effort
  if (t.duration_minutes) return t.duration_minutes <= 15 ? 'easy' : t.duration_minutes >= 45 ? 'big' : 'medium'
  return QUICK.test(t.text.trim()) ? 'easy' : BIG.test(t.text) ? 'big' : null
}
// Stays whatever your energy: it's important, it has a time, or someone's waiting on it.
export const mustDo = t => !!t.pinned || ['urgent', 'high'].includes(t.priority_level) || !!t.scheduled_time || !!t.business_item_id || !!t.partner_assignment_id

// One line on what your energy did to the day.
export function daySays(level, { now, wait, big, off }, small) {
  if (level === 'up') return big ? `Bigger day: ${big === 1 ? 'your big one is' : `your ${big} big ones are`} near the top.` : off ? 'Nothing big on your list, but there are things you put off.' : 'Nothing big on your list yet. Add something you’ve been meaning to do.'
  const habits = small ? 'small habits only' : ''
  if (wait) return `Easier day: ${now} to-do${now === 1 ? '' : 's'} for today, ${wait} can wait${habits ? `, ${habits}` : ''}.`
  return `${now ? 'Your list is light today.' : 'Nothing left on your list.'}${habits ? ' Small habits only.' : ''}`
}

const FEW = 3
// On a low day: what to show, and what can wait. The list is topped up to three
// so it never looks empty, with anything but the big ones.
export function lowDay(list, timing) {
  const keep = new Set(list.filter(t => mustDo(t) || t.id === timing || sizeOf(t) === 'easy'))
  for (const t of list) if (keep.size < FEW && !keep.has(t) && sizeOf(t) !== 'big') keep.add(t)
  if (!keep.size && list.length) keep.add(list[0])
  // An easy one goes first, to get you going.
  const now = list.filter(t => keep.has(t)), start = now.find(t => sizeOf(t) === 'easy') || now[0]
  return { start, now: start ? [start, ...now.filter(t => t !== start)] : now, wait: list.filter(t => !keep.has(t)) }
}
// Up for it: what's important is still first, then the big ones.
const rank = t => (mustDo(t) ? 0 : sizeOf(t) === 'big' ? 1 : 2)
export const upDay = list => [...list].sort((a, b) => rank(a) - rank(b))
