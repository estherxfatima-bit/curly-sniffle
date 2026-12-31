import { useEffect, useState } from 'react'
import { moveTo, plain, same } from '../../lib/books'
import { suggestBooks } from '../../lib/claude'
import { searchBooks } from '../../lib/openLibrary'
import { useSave } from '../../hooks/useSave'
import { Side } from '../money/bits'
import { Cover } from './bits'

// Asks Claude for a few books, grounded in what's already on the shelf, then
// looks each one up so there's a cover and a way to add it — nothing lands
// on the shelf without a tap.
export default function Suggest({ books, onAdd, onClose }) {
  const { busy, note, run } = useSave()
  const [state, setState] = useState('loading') // loading | ready | problem
  const [problem, setProblem] = useState('')
  const [picks, setPicks] = useState([])
  const [added, setAdded] = useState(new Set())
  const [dismissed, setDismissed] = useState(new Set())

  useEffect(() => { ask() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  async function ask() {
    setState('loading')
    try {
      const shelf = books.map(b => ({ title: b.title, author: b.author, rating: b.rating, genres: b.genres }))
      const suggestions = await suggestBooks(shelf)
      if (!suggestions.length) throw new Error("Couldn't come up with anything new from your shelf. Add a few more books and try again.")
      const found = await Promise.all(suggestions.map(async s => {
        try {
          const hits = await searchBooks(`${s.title} ${s.author || ''}`.trim())
          const hit = hits.find(h => plain(h.title) === plain(s.title)) || hits[0] || null
          return { ...s, ...(hit || {}), title: hit?.title || s.title, author: hit?.author || s.author }
        } catch { return s }
      }))
      // Claude is told not to repeat the shelf, but check anyway — and drop anything two suggestions agreed on twice.
      const seen = new Set(), unique = []
      for (const b of found) {
        if (books.some(x => same(x, b))) continue
        const key = plain(b.title)
        if (seen.has(key)) continue
        seen.add(key); unique.push(b)
      }
      if (!unique.length) throw new Error('Everything it suggested is already on your shelf. Try again for a different batch.')
      setPicks(unique)
      setState('ready')
    } catch (e) {
      setProblem(e.message || "Couldn't get suggestions just now. Try again in a minute.")
      setState('problem')
    }
  }

  const add = b => run(async () => {
    const { ol_key = null, title, author, cover_url = null, pages = null } = b
    await onAdd({ ol_key, title, author: author || null, cover_url, pages, started_at: null, ...moveTo({ pages }, 'wishlist') })
    setAdded(prev => new Set(prev).add(title))
  })

  const shown = picks.filter(b => !dismissed.has(b.title))

  return (
    <Side title="Suggest something new" onClose={onClose}>
      <div className="bk-suggest">
        {state === 'loading' && <p className="wk-quiet">Looking at your shelf for ideas…</p>}
        {state === 'problem' && <>
          <p className="wk-error" role="alert">{problem}</p>
          <button type="button" className="btn btn-career" onClick={ask}>Try again</button>
        </>}
        {state === 'ready' && <>
          {note}
          <ul>{shown.map(b => (
            <li key={b.title}>
              <Cover book={b} />
              <div>
                <b>{b.title}</b>
                <small>{b.author || 'Author unknown'}</small>
                {b.why && <p>{b.why}</p>}
              </div>
              {added.has(b.title)
                ? <em>On your shelf</em>
                : <div className="bk-suggest-acts">
                  <button type="button" className="wk-link" disabled={busy} onClick={() => add(b)}>Add to wishlist</button>
                  <button type="button" className="wk-link" disabled={busy} onClick={() => setDismissed(prev => new Set(prev).add(b.title))}>Not for me</button>
                </div>}
            </li>
          ))}</ul>
          {!shown.length && <p className="wk-quiet">That's all of them. <button type="button" className="wk-link" onClick={ask}>Ask for more</button></p>}
          {shown.length > 0 && <button type="button" className="wk-link" onClick={ask}>Ask for a different batch</button>}
        </>}
      </div>
    </Side>
  )
}
