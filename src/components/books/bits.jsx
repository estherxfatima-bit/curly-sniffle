import { useState } from 'react'
import { Star } from 'lucide-react'
import { bigCover, cloth } from '../../lib/books'

// The real cover, or a plain cloth one with the title on it.
export function Cover({ book, className = '' }) {
  const [bad, setBad] = useState(null), src = bigCover(book.cover_url)
  if (src && bad !== src) return <span className={`bk-cover ${className}`}><img src={src} alt="" loading="lazy" onError={() => setBad(src)} /></span>
  const long = Math.max(...book.title.split(/\s+/).map(w => w.length)), size = Math.min(17, 78 / (long * .62), book.title.length > 34 ? 11 : 17)
  return <span className={`bk-cover cloth ${className}`} style={{ background: cloth(book) }} aria-hidden="true"><span><b style={{ fontSize: `${size}cqi` }}>{book.title}</b><small>{book.author}</small></span></span>
}

export function Stars({ on = 0, pick, size = 17 }) {
  const star = n => <Star key={n} size={size} strokeWidth={1.8} fill={n <= on ? 'currentColor' : 'none'} />
  if (!pick) return on ? <span className="bk-stars" role="img" aria-label={`${on} out of 5`}>{[1, 2, 3, 4, 5].map(star)}</span> : null
  return <span className="bk-stars pick" role="group" aria-label="Your rating">{[1, 2, 3, 4, 5].map(n => <button type="button" key={n} aria-label={`${n} out of 5`} aria-pressed={n === on} onClick={() => pick(n === on ? null : n)}>{star(n)}</button>)}</span>
}

// Page 84 of 240
export function PageNow({ book, onSave }) {
  const [now, setNow] = useState(book.page ?? ''), [all, setAll] = useState(book.pages ?? ''), digits = set => e => set(e.target.value.replace(/\D/g, '').slice(0, 5))
  const [was, setWas] = useState([book.page, book.pages])
  if (was[0] !== book.page || was[1] !== book.pages) { setWas([book.page, book.pages]); setNow(book.page ?? ''); setAll(book.pages ?? '') }
  const save = () => {
    const pages = Number(all) || null, page = now === '' ? null : Math.min(Number(now), pages || Infinity)
    if (page !== (book.page ?? null) || pages !== (book.pages ?? null)) onSave({ page, pages })
    else { setNow(book.page ?? ''); setAll(book.pages ?? '') }
  }
  const enter = e => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur() } }
  return <p className="bk-page"><span>Page</span><input inputMode="numeric" aria-label="Page you’re on" placeholder="0" value={now} onChange={digits(setNow)} onBlur={save} onKeyDown={enter} /><span>of</span><input inputMode="numeric" aria-label="Pages in the book" placeholder="?" value={all} onChange={digits(setAll)} onBlur={save} onKeyDown={enter} /></p>
}

// "Thriller, 336 pages": the narrowest genres we have, and how long it is.
export function Tags({ book }) {
  const g = book.genres || [], kinds = g.length > 1 ? g.filter(x => x !== 'Fiction' && x !== 'Non-fiction') : g
  return kinds.length || book.pages ? <span className="bk-tags">{kinds.slice(0, 2).map(k => <i key={k}>{k}</i>)}{book.pages && <em>{book.pages} pages</em>}</span> : null
}
