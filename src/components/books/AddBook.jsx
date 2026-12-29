import { useEffect, useState } from 'react'
import { iso, moveTo, same } from '../../lib/books'
import { searchBooks } from '../../lib/openLibrary'
import { useSave } from '../../hooks/useSave'
import { Side } from '../money/bits'
import { Chips } from '../food/bits'
import { Cover } from './bits'

const AS = [['wishlist', 'Want to read'], ['reading', 'Reading now'], ['completed', 'Already read']]

// Type a title or a writer, tap the book, and it's on the shelf.
export default function AddBook({ books, start = 'wishlist', onAdd, onClose }) {
  const { busy, note, run } = useSave(), [as, setAs] = useState(start), [q, setQ] = useState(''), [got, setGot] = useState({ q: '', list: [] }), [own, setOwn] = useState(null), [added, setAdded] = useState('')
  const ask = q.trim(), waiting = ask.length > 1 && got.q !== ask
  useEffect(() => {
    if (ask.length < 2) return
    let live = true
    const t = setTimeout(async () => { try { const list = await searchBooks(ask); if (live) setGot({ q: ask, list }) } catch (e) { if (live) setGot({ q: ask, list: [], problem: e.message }) } }, 400)
    return () => { live = false; clearTimeout(t) }
  }, [ask])
  const add = b => run(async () => {
    const { ol_key = null, title, author, cover_url = null, pages = null } = b
    await onAdd({ ol_key, title, author: author || null, cover_url, pages, started_at: null, ...moveTo({ pages }, as), ...(as === 'completed' ? { started_at: null } : {}), ...(as === 'reading' ? { started_at: iso(new Date()) } : {}) })
    setAdded(title); setOwn(null); setQ('')
  })
  return (
    <Side title="Add a book" onClose={onClose}>
      <div className="bk-add">
        <Chips label="Where it goes" options={AS} on={as} pick={setAs} />
        {own ? (
          <form className="bk-own" onSubmit={e => { e.preventDefault(); if (own.title.trim()) add({ title: own.title.trim(), author: own.author.trim(), pages: Number(own.pages) || null }) }}>
            <label>Title<input autoFocus maxLength={200} value={own.title} onChange={e => setOwn({ ...own, title: e.target.value })} /></label>
            <label>Author<input maxLength={120} value={own.author} onChange={e => setOwn({ ...own, author: e.target.value })} /></label>
            <label>Pages, if you know<input inputMode="numeric" value={own.pages} onChange={e => setOwn({ ...own, pages: e.target.value.replace(/\D/g, '').slice(0, 5) })} /></label>
            <p><button className="btn btn-career" disabled={busy || !own.title.trim()}>Add it</button><button type="button" className="wk-link" onClick={() => setOwn(null)}>Back to search</button></p>
          </form>
        ) : <>
          <input className="bk-find" type="search" aria-label="Title or author" placeholder="Title or author" autoFocus value={q} onChange={e => { setQ(e.target.value); setAdded('') }} />
          {added && <p className="bk-added" role="status"><b>{added}</b> is on your shelf. Add another, or close this.</p>}
          {waiting && <p className="wk-quiet">Looking…</p>}
          {!waiting && ask.length > 1 && got.problem && <p className="wk-error" role="alert">{got.problem}</p>}
          {!waiting && ask.length > 1 && !got.problem && !got.list.length && <p className="wk-quiet">Nothing found for “{ask}”.</p>}
          {ask.length > 1 && got.list.length > 0 && <ul className={waiting ? 'old' : ''}>{got.list.map((b, i) => { const have = books.some(x => same(x, b)); return <li key={b.ol_key || i}><button type="button" disabled={busy || have} onClick={() => add(b)}><Cover book={b} /><span><b>{b.title}</b><small>{[b.author, b.year].filter(Boolean).join(', ')}</small></span><em>{have ? 'On your shelf' : 'Add'}</em></button></li> })}</ul>}
          {note}
          <button type="button" className="wk-link" onClick={() => setOwn({ title: ask, author: '', pages: '' })}>Can’t find it? Type it in yourself</button>
        </>}
      </div>
    </Side>
  )
}
