import { plain } from './books'

const FIELDS = 'key,title,author_name,cover_i,number_of_pages_median,first_publish_year'
const open = async (q, limit) => { const r = await fetch(`https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=${limit}&fields=${FIELDS}`); if (!r.ok) throw new Error('Open Library'); return (await r.json()).docs || [] }
const google = async q => { const r = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=12&fields=items(volumeInfo/title,volumeInfo/authors,volumeInfo/imageLinks,volumeInfo/pageCount,volumeInfo/publishedDate)`); if (!r.ok) throw new Error('Google Books'); return ((await r.json()).items || []).map(i => fromGoogle(i.volumeInfo || {})) }

const fromOpen = d => ({ ol_key: d.key, title: d.title, author: d.author_name?.[0] || null, year: d.first_publish_year || null, pages: d.number_of_pages_median || null, cover_url: d.cover_i ? `https://covers.openlibrary.org/b/id/${d.cover_i}-M.jpg` : null })
const fromGoogle = v => ({ ol_key: null, title: v.title, author: v.authors?.[0] || null, year: Number(v.publishedDate?.slice(0, 4)) || null, pages: v.pageCount || null, cover_url: (v.imageLinks?.thumbnail || v.imageLinks?.smallThumbnail || '').replace('http://', 'https://') || null })
const surname = a => plain(a).split(' ').pop()
const alike = (a, b) => plain(a.title) === plain(b.title) && (!a.author || !b.author || surname(a.author) === surname(b.author))

// Both libraries at once. Open Library's list comes first, and Google fills its gaps.
export async function searchBooks(query) {
  const q = query.trim()
  if (!q) return []
  const [a, b] = await Promise.allSettled([open(q, 12), google(q)])
  if (a.status === 'rejected' && b.status === 'rejected') throw new Error('The book search isn’t answering. Try again in a minute, or add it yourself.')
  const others = b.value || [], list = (a.value || []).map(fromOpen).map(x => { const y = others.find(o => alike(o, x)); return { ...x, cover_url: x.cover_url || y?.cover_url || null, pages: x.pages || y?.pages || null } })
  for (const y of others) if (y.title && !list.some(x => alike(x, y))) list.push(y)
  return list.slice(0, 14)
}

// A missing cover or page count for a book you already have. Only from the same book.
export async function fillIn(book) {
  const found = { cover_url: null, pages: null }, take = x => { found.cover_url ||= x.cover_url; found.pages ||= x.pages }
  if (book.ol_key) try { (await open(`key:${book.ol_key}`, 1)).map(fromOpen).forEach(take) } catch { /* try the other one */ }
  if (!found.cover_url || !found.pages) try { (await google(`${book.title} ${book.author || ''}`)).filter(x => alike(x, book)).forEach(take) } catch { /* it keeps the plain cover */ }
  return found
}
