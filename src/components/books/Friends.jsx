import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { iso, moveTo, same } from '../../lib/books'
import { useSave } from '../../hooks/useSave'
import { Chips } from '../food/bits'
import { Cover, Tags } from './bits'

const ROWS = [['reading', 'Reading now'], ['wishlist', 'Wants to read'], ['completed', 'Finished']], FEW = 6

// What your partners are reading and want to read, with a way to add any of it to your own page.
export default function Friends({ books, shares, onAdd, onShare }) {
  const [got, setGot] = useState(null), [who, setWho] = useState(null), [all, setAll] = useState(''), { busy, note, run } = useSave(), { owners, names, viewers } = shares, key = owners.join()
  useEffect(() => {
    if (!key) return
    let live = true
    supabase.rpc('books_shared_with_me').then(({ data, error }) => { if (live) setGot(error ? 'failed' : data || []) })
    return () => { live = false }
  }, [key])
  const people = owners.filter(id => names[id]), on = people.includes(who) ? who : people[0], theirs = Array.isArray(got) ? got.filter(b => b.owner_id === on) : []
  const add = (b, status) => run(() => onAdd({ ol_key: b.ol_key, title: b.title, author: b.author, cover_url: b.cover_url, pages: b.pages, about: b.about, genres: b.genres, started_at: null, ...moveTo({ pages: b.pages }, status), ...(status === 'reading' ? { started_at: iso(new Date()) } : {}) }))
  const shared = viewers.map(id => names[id]).filter(Boolean).join(' and ')
  return (
    <section className="bk-friends">
      <header className="bk-bar"><h2>From your partners</h2><span><button type="button" className="btn fd-more" onClick={onShare}>{shared ? `Shared with ${shared}` : 'Share my books'}</button></span></header>
      {note}
      {!people.length && <p className="bk-line">When a partner shares their books, you’ll see what they’re reading here and can add any to your own page.</p>}
      {got === 'failed' && people.length > 0 && <p className="bk-line">Their books didn’t load. Refresh the page to try again.</p>}
      {people.length > 1 && <Chips label="Whose books" options={people.map(id => [id, names[id]])} on={on} pick={id => { setWho(id); setAll('') }} />}
      {people.length > 0 && Array.isArray(got) && !theirs.length && <p className="bk-line">{names[on]} hasn’t added any books yet.</p>}
      {ROWS.map(([status, says]) => {
        const list = theirs.filter(b => b.status === status), shown = all === status ? list : list.slice(0, FEW)
        return list.length > 0 && <div key={status}><h3>{people.length > 1 ? says : `${names[on]}: ${says.toLowerCase()}`} <i>{list.length}</i></h3>
          <div className="bk-lend">{shown.map(b => { const have = books.some(x => same(x, b)); return (
            <article key={b.id}><Cover book={b} /><div><b>{b.title}</b><small>{b.author}</small><Tags book={b} />
              {have ? <em>On your shelf</em> : <p className="bk-do"><button type="button" className="btn fd-more" disabled={busy} aria-label={`Add ${b.title} to want to read`} onClick={() => add(b, 'wishlist')}>Want to read</button><button type="button" className="wk-link" disabled={busy} aria-label={`Start ${b.title}`} onClick={() => add(b, 'reading')}>Start it</button></p>}</div></article>) })}</div>
          {list.length > FEW && <button type="button" className="wk-link bk-all" onClick={() => setAll(all === status ? '' : status)}>{all === status ? 'Show fewer' : `Show all ${list.length}`}</button>}</div>
      })}
    </section>
  )
}
