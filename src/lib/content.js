// The thinking behind Content. Nothing here talks to the database.
import { addDays, differenceInCalendarDays, format, parseISO, startOfWeek } from 'date-fns'
import { iso } from './wellness'

export const PLACES = ['TikTok', 'Instagram', 'YouTube', 'Pinterest', 'Substack']
export const CHECKS = [['rough_cut', 'Rough cut'], ['captions', 'Words on screen'], ['sound', 'Sound'], ['colour_grade', 'Colour'], ['caption_written', 'Caption written'], ['hook_reviewed', 'Opening line checked']]
export const MAKING = [['Filming scheduled', 'To film'], ['Filmed', 'Filmed'], ['Editing', 'Editing']]
export const stages = person => [['idea', 'Idea'], ['make', 'Make'], ...(person ? [['with', `With ${person}`]] : []), ['ready', 'Ready'], ['posted', 'Posted']]

export const colourOf = (topics, name) => topics.find(t => t.name === name)?.color || 'var(--text-2)'

// Two older columns both say how far along an idea is, so read them together.
const HELD = { 'Filming scheduled': 'make', Filmed: 'make', Editing: 'make', 'With someone': 'with', 'Ready to post': 'ready', Posted: 'posted' }
export function stageOf(i, person = true) {
  if (i.status === 'Posted') return 'posted'
  const s = HELD[i.production_stage] || (i.status && i.status !== 'Idea' ? 'make' : 'idea')
  return s === 'with' && !person ? 'make' : s
}
export function moved(i, to, today) {
  const p = { idea: ['Idea', 'Idea'], make: ['Filming scheduled', 'Film next'], with: ['With someone', 'Ready to edit'], ready: ['Ready to post', 'Ready to edit'], posted: ['Posted', 'Posted'] }[to]
  return { production_stage: p[0], status: p[1], posted_date: to === 'posted' ? i.posted_date || today : null, ...(to === 'with' && { sent_on: today }), ...(to !== 'with' && stageOf(i) === 'with' && { needs: null }) }
}
// What the full list changes when you pick a status there.
export const fromStatus = (i, status, today) => ({ status, production_stage: { 'Film next': 'Filming scheduled', 'Ready to edit': 'Filmed', 'Pull clip': 'Editing', Posted: 'Posted' }[status] || 'Idea', posted_date: status === 'Posted' ? i.posted_date || today : null })

const monday = d => startOfWeek(d, { weekStartsOn: 1 })
export const inWeek = (ideas, start) => { const a = iso(start), b = iso(addDays(start, 7)); return ideas.filter(i => i.posted_date && stageOf(i) === 'posted' && i.posted_date >= a && i.posted_date < b) }
export const weeksBack = (ideas, now, n = 5) => Array.from({ length: n }, (_, k) => { const start = addDays(monday(now), (k - n + 1) * 7); return { start, n: inWeek(ideas, start).length, says: k === n - 1 ? 'Now' : format(start, 'd MMM') } })

const WORDS = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven'], word = n => WORDS[n] || String(n), big = s => s[0].toUpperCase() + s.slice(1)
export function heading(done, want) {
  if (!want) return done ? `${big(word(done))} posted this week` : 'Nothing planned this week'
  if (!done) return `${big(word(want))} to post this week`
  return done < want ? `${big(word(done))} posted, ${word(want - done)} to go` : done === want ? 'That’s this week done' : `${big(word(done))} posted, more than you planned`
}

// A day in the words you'd use: today, Saturday, 14 January.
export function dayName(d, today) {
  const n = differenceInCalendarDays(parseISO(d), parseISO(today))
  return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : n > 1 && n < 7 ? format(parseISO(d), 'EEEE') : n < 0 && n > -7 ? `last ${format(parseISO(d), 'EEEE')}` : format(parseISO(d), 'd MMMM')
}
export function cardSays(i, s, today) {
  if (s === 'posted') return [i.posted_date && big(dayName(i.posted_date, today)), i.posted_where].filter(Boolean).join(', ')
  if (s === 'with') return i.sent_on ? `Sent ${dayName(i.sent_on, today)}` : ''
  if (s === 'ready') return i.caption_notes ? (i.post_on ? `Post it ${dayName(i.post_on, today)}` : 'Ready to post') : 'Needs a caption'
  const film = i.film_on && !['Filmed', 'Editing'].includes(i.production_stage) && (i.film_on < today ? `You planned to film it ${dayName(i.film_on, today)}` : `Film ${dayName(i.film_on, today)}`)
  return film || (s === 'make' ? { Filmed: 'Filmed', Editing: 'Editing' }[i.production_stage] : '') || (i.post_on ? `Post it ${dayName(i.post_on, today)}` : '')
}

// The one thing to do next: whatever is nearest to being posted.
export function upNext(ideas, person, today) {
  const near = i => (i.post_on ? Math.max(-9, Math.min(9, differenceInCalendarDays(parseISO(i.post_on), parseISO(today)))) : 9)
  return ideas.map(i => {
    const s = stageOf(i, person), p = i.production_stage
    if (s === 'ready') return i.caption_notes ? { i, rank: 0, says: 'It’s done and the caption is written. It just needs posting.', button: 'I’ve posted it', to: 'posted' } : { i, rank: 1, says: 'It’s edited. It just needs a caption.', button: 'Write the caption', open: 'caption' }
    if (s === 'with') return i.needs ? { i, rank: 2, says: `${person} is waiting for ${i.needs}.`, button: 'I’ve sent it', patch: { needs: null }, done: `${person} has what they need.` } : null
    if (s === 'make') {
      if (p === 'Editing') return { i, rank: 3, says: 'You’re editing this one.', button: 'It’s edited', to: 'ready' }
      if (p === 'Filmed') return { i, rank: 4, says: 'It’s filmed. Next is the edit.', button: person ? `I’ve sent it to ${person}` : 'Start editing', ...(person ? { to: 'with' } : { patch: { production_stage: 'Editing' }, done: 'Editing now.' }) }
      return i.film_on && i.film_on > today ? { i, rank: 6, says: `You’re filming it ${dayName(i.film_on, today)}.`, button: 'See the plan', open: 'film' } : { i, rank: 5, says: i.film_on === today ? 'You planned to film it today.' : 'It’s ready to film.', button: 'It’s filmed', patch: { production_stage: 'Filmed' }, done: 'Filmed.' }
    }
    return s === 'idea' ? { i, rank: 7 + (i.hook ? 0 : 1), says: i.hook ? 'It already has an opening line. Pick a day to film it.' : 'Start with an opening line.', button: i.hook ? 'Pick a day' : 'Write one', open: i.hook ? 'film' : 'hook' } : null
  }).filter(Boolean).sort((a, b) => a.rank - b.rank || near(a.i) - near(b.i) || (a.i.created_at || '').localeCompare(b.i.created_at || ''))
}

// Series first, then the batches you film together.
export function groups(ideas, batches) {
  const names = [...new Set(ideas.map(i => i.series).filter(Boolean))], count = l => l.filter(i => stageOf(i) === 'posted').length
  const series = names.map(name => { const all = ideas.filter(i => i.series === name).sort((a, b) => (a.part || 999) - (b.part || 999) || (a.created_at || '').localeCompare(b.created_at || '')); return { kind: 'A series', name, all, done: count(all) } }).filter(g => g.all.length > 1)
  const more = batches.map(b => { const all = ideas.filter(i => i.batch === b.name); return { kind: 'Filmed together', name: b.name, all, done: count(all), film: (b.filming_dates || []).map(d => d.date).filter(Boolean).sort() } }).filter(g => g.all.length)
  return [...series, ...more].filter(g => g.done < g.all.length)
}
export const shortName = i => (i.series && /, part \d+: /.test(i.title) ? big(i.title.replace(/^.*?, part \d+: /, '')) : i.title)
export const fromParts = (name, lines) => lines.map((x, k) => ({ series: name, part: k + 1, title: `${name}, part ${k + 1}: ${x}` }))

// What goes on each day of the calendar.
export function onCalendar(ideas, batches, person) {
  const out = []
  for (const i of ideas) {
    const s = stageOf(i, person)
    if (s === 'posted') { if (i.posted_date) out.push({ day: i.posted_date, i, is: 'posted' }); continue }
    if (i.post_on) out.push({ day: i.post_on, i, is: 'post' })
    if (i.film_on && !['Filmed', 'Editing'].includes(i.production_stage) && ['idea', 'make'].includes(s)) out.push({ day: i.film_on, i, is: 'film' })
  }
  for (const b of batches) for (const d of b.filming_dates || []) if (d.date) out.push({ day: d.date, b, is: 'film', when: d.time })
  return out
}
// A link on its own is something you saw. Words with a link are an idea.
export function readIdea(text) {
  const url = text.match(/https?:\/\/\S+/)?.[0] || null, rest = text.replace(url || '', '').replace(/\s+/g, ' ').trim()
  return { url, title: rest.slice(0, 200) }
}
