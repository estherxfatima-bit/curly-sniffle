import { supabase } from './supabase'

export const CATEGORIES = ['Creative Skills', 'Marketing & Strategy', 'Tech & Tools', 'Business & Finance', 'Personal Development', 'Other']
// The research list is kept as one hidden topic of this type.
export const RESEARCH = 'Research list'
export const RESOURCE_TYPES = ['Course', 'Book', 'Article', 'Video', 'Podcast', 'Tool', 'Other']

export const doneOf = steps => steps.filter(s => s.status === 'Done').length

// Where a track really is. On hold and Finished are choices; the rest follows
// from its steps, so it can't say "Not started" with everything ticked.
export function stateOf(track, steps) {
  if (track.status === 'On hold') return 'On hold'
  if (track.status === 'Complete') return 'Finished'
  const begun = track.status === 'In progress' || steps.some(s => s.status !== 'Not started')
  return begun ? 'Learning now' : 'Up next'
}
export const STATES = ['Learning now', 'Up next', 'On hold', 'Finished']

export const inOrder = steps => [...steps].sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at))

// A web address that is safe to open, or null.
export function webLink(text) {
  const t = (text || '').trim()
  if (!t) return null
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`)
    return /^https?:$/.test(url.protocol) && url.hostname.includes('.') ? url.href : null
  } catch { return null }
}

export const lengthOf = mins => !mins ? '' : mins < 60 ? `${mins} min` : `${+(mins / 60).toFixed(1)} hr`

// Every change goes through here, so a failed save is always reported.
export async function write(query) {
  const { data, error } = await query
  if (error) { console.error('[learning]', error.message); throw new Error("That didn't save. Check your connection and try again.") }
  return data
}

export const table = name => supabase.from(`learning_${name}`)
