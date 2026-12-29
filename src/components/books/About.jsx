import { useState } from 'react'
import { ALL_GENRES } from '../../lib/bookGenres'
import { describeBook } from '../../lib/claude'
import { useSave } from '../../hooks/useSave'
import { Chips } from '../food/bits'

// What the book's about and what kind it is. Both can be changed.
export default function About({ book, onChange }) {
  const { busy, note, run } = useSave(), [more, setMore] = useState(false), [own, setOwn] = useState(null), [picking, setPicking] = useState(false), genres = book.genres || [], long = book.about?.length > 330
  const flip = g => run(() => onChange({ genres: genres.includes(g) ? genres.filter(x => x !== g) : [...genres, g].slice(-6) }))
  return (
    <section className="bk-blurb"><h3>What it’s about</h3>
      {own !== null ? <form onSubmit={e => { e.preventDefault(); run(async () => { await onChange({ about: own.trim() || null, about_ai: false }); setOwn(null) }) }}><textarea autoFocus rows={6} maxLength={5000} aria-label="What it’s about" placeholder="Type it, or paste the back cover" value={own} onChange={e => setOwn(e.target.value)} /><p><button className="btn btn-career" disabled={busy}>Save</button><button type="button" className="wk-link" onClick={() => setOwn(null)}>Cancel</button></p></form>
        : book.about ? <><p className={long && !more ? 'cut' : ''}>{book.about}</p><p className="bk-small">{long && <button type="button" className="wk-link" aria-expanded={more} onClick={() => setMore(!more)}>{more ? 'Show less' : 'Read it all'}</button>}<button type="button" className="wk-link" onClick={() => setOwn(book.about)}>Change it</button>{book.about_ai && <span>Written by AI, so check it if it matters.</span>}</p></>
          : <><p className="wk-quiet">The free book libraries don’t have a description of this one.</p><p className="bk-small"><button type="button" className="btn fd-more" disabled={busy} onClick={() => run(async () => { const got = await describeBook(book, ALL_GENRES); await onChange({ about: got.about, about_ai: true, ...(!genres.length && got.genres.length ? { genres: got.genres } : {}) }) })}>{busy ? 'Writing…' : 'Write a short one for me'}</button><button type="button" className="wk-link" onClick={() => setOwn('')}>Type my own</button></p></>}
      <div className="bk-kinds">{genres.map(g => <span key={g}>{g}</span>)}<button type="button" className="wk-link" aria-expanded={picking} onClick={() => setPicking(!picking)}>{picking ? 'Done choosing' : genres.length ? 'Change genres' : 'Add genres'}</button></div>
      {picking && <Chips label="Genres" options={ALL_GENRES.map(g => [g, g])} on={genres} pick={flip} />}
      {note}
    </section>
  )
}
