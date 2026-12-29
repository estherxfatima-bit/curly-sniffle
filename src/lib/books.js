import { format, parseISO } from 'date-fns'
import { getQuarterFromDate } from './constants'

export const STATES = [['wishlist', 'Want to read'], ['reading', 'Reading'], ['paused', 'Paused'], ['completed', 'Finished']]
export const iso = d => format(d, 'yyyy-MM-dd')
export const quarterOf = day => { const d = parseISO(day); return `${getQuarterFromDate(d)} ${d.getFullYear()}` } // partners' summaries count by this
export const pctOf = b => (b.pages && b.page != null ? Math.min(100, Math.round((b.page / b.pages) * 100)) : null)
export const same = (a, b) => (a.ol_key && a.ol_key === b.ol_key) || (plain(a.title) === plain(b.title) && plain(a.author) === plain(b.author))
export const plain = t => (t || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, ' ').trim()
const yearOf = b => (b.finished_at ? b.finished_at.slice(0, 4) : b.quarter?.match(/\d{4}/)?.[0] || 'Before')

// What changes when a book moves from one place to another.
export function moveTo(book, status, day = iso(new Date())) {
  if (status === 'completed') return { status, finished_at: day, quarter: quarterOf(day), ...(book.pages ? { page: book.pages } : {}) }
  const again = book.status === 'completed'
  return { status, finished_at: null, quarter: null, ...(status === 'reading' && (!book.started_at || again || book.status === 'wishlist') ? { started_at: day } : {}), ...(again && book.page != null ? { page: 0 } : {}) }
}

export function shelves(books) {
  const by = s => books.filter(b => b.status === s), years = {}
  for (const b of by('completed')) (years[yearOf(b)] ||= []).push(b)
  for (const list of Object.values(years)) list.sort((a, b) => (b.finished_at || '').localeCompare(a.finished_at || ''))
  return { reading: by('reading').sort((a, b) => (b.started_at || '').localeCompare(a.started_at || '')), paused: by('paused'), next: by('wishlist'), years: Object.entries(years).sort(([a], [b]) => (a === 'Before') - (b === 'Before') || b.localeCompare(a)) }
}

// The cover a book gets when there's no picture of it: always the same one for the same book.
const CLOTH = ['#2f4c9c', '#8f2f2a', '#3f5a2c', '#b5521a', '#5b3f78', '#0f5f74', '#a8325c', '#7a4a12']
export const cloth = b => { const n = [...plain(b.title)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261); return CLOTH[((n ^ (n >>> 13)) >>> 0) % CLOTH.length] }
// Open Library keeps a bigger one, and says so when there isn't one.
export const bigCover = url => (url?.includes('covers.openlibrary.org') ? `${url.replace(/-[SML]\.jpg.*$/, '-L.jpg')}?default=false` : url)
export const anyOf = list => list[Math.floor(Math.random() * list.length)]
export const INK = { colour: '#2f4c9c' } // the ring on a card
