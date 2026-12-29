import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import '../weekly.css'
import '../finance.css'
import '../food.css'
import '../books.css'
import { useAuth } from '../hooks/useAuth'
import { useBooks } from '../hooks/useBooks'
import { useSave } from '../hooks/useSave'
import { useStored } from '../hooks/useStored'
import { INK, anyOf, moveTo, shelves } from '../lib/books'
import Ring from '../components/ui/Ring'
import { Also, Notes, Now } from '../components/books/Reading'
import Book from '../components/books/Book'
import AddBook from '../components/books/AddBook'
import { Cover, Stars } from '../components/books/bits'

const FEW = 12

export default function BooksPage() {
  const { user } = useAuth(), shelf = useBooks(user), { books } = shelf, kept = useStored(user.id, 'books'), aims = kept.value?.[0]?.aims || {}, { busy, note, run } = useSave()
  const [side, setSide] = useState(null), [pick, setPick] = useState(null), [all, setAll] = useState(false), [aiming, setAiming] = useState(null)
  if (!books) return <div className="wk bk"><p className="wk-empty">{shelf.failed ? <>Your books didn’t load. <button className="wk-link" onClick={shelf.refresh}>Try again</button></> : 'Loading…'}</p></div>

  const { reading, paused, next, years } = shelves(books), now = new Date(), year = now.getFullYear(), read = years.find(([y]) => y === String(year))?.[1].length || 0
  // In December, a new aim is for the year that's coming.
  const aim = aims[year], ahead = now.getMonth() === 11 && !aim ? year + 1 : year, open = side?.id && books.find(b => b.id === side.id), chosen = next.find(b => b.id === pick), [top, ...also] = reading
  const change = b => patch => shelf.change(b.id, patch), move = (b, s) => run(() => shelf.change(b.id, moveTo(b, s)))
  const finish = b => run(async () => { await shelf.change(b.id, moveTo(b, 'completed')); setSide({ id: b.id, finished: true }) })
  const choose = () => { const rest = next.filter(b => b.id !== pick); setPick(anyOf(rest.length ? rest : next).id) }
  const setAim = e => { e.preventDefault(); const n = Number(aiming) || null; run(async () => { if (kept.value === undefined) throw new Error('That didn’t save. Refresh the page and try again.'); await kept.save([{ ...kept.value[0], aims: { ...aims, [ahead]: n } }]); setAiming(null) }) }

  return (
    <div className="wk mo bk">
      {top ? <Now key={top.id} book={top} busy={busy} onChange={p => run(() => change(top)(p))} onFinish={() => finish(top)} onPause={() => move(top, 'paused')} onOpen={() => setSide({ id: top.id })} />
        : <header className="wk-head bk-head none"><div><p>Books</p><div><h1>What’s next to read?</h1><p>{next.length ? 'Start one from your list, or let the shelf pick.' : 'Add the book you’re on, or one you’d like to read.'}</p></div>
          <div className="bk-acts"><span>{next.length > 0 && <button type="button" className="btn bk-main" onClick={choose}>Pick one for me</button>}<button type="button" className={next.length ? 'bk-plain' : 'btn bk-main'} onClick={() => setSide({ add: 'reading' })}>Add a book</button></span></div></div></header>}
      {note}

      <div className="mo-cards bk-cards">
        {top && <Notes key={top.id} book={top} onChange={change(top)} />}
        <article className={`mo-card bk-year ${top ? '' : 'wide'}`}><h2>{year}</h2>
          <div>{aim ? <Ring pct={Math.round((read / aim) * 100)} cat={INK} size={104} /> : null}<p><b>{read}{aim ? <small> of {aim}</small> : null}</b>{read === 1 && !aim ? 'book finished' : 'books finished'}</p></div>
          {aiming !== null ? <form onSubmit={setAim}><label>Books in {ahead}<input autoFocus inputMode="numeric" value={aiming} onChange={e => setAiming(e.target.value.replace(/\D/g, '').slice(0, 3))} /></label><button className="btn btn-career" disabled={busy}>Save</button><button type="button" className="wk-link" onClick={() => setAiming(null)}>Cancel</button></form>
            : <button type="button" className="wk-link" onClick={() => setAiming(String(aims[ahead] || ''))}>{!aims[ahead] ? `Set an aim for ${ahead}` : ahead === year ? 'Change the aim' : `Aiming for ${aims[ahead]} in ${ahead}`}</button>}
        </article>
      </div>

      {also.length > 0 && <section><header className="bk-bar"><h2>Also reading</h2></header><div className="bk-alsos">{also.map(b => <Also key={b.id} book={b} onOpen={() => setSide({ id: b.id })} />)}</div></section>}

      {books.length > 0 && <section><header className="bk-bar"><h2>Want to read <i>{next.length || ''}</i></h2><span>{next.length > 1 && top && <button type="button" className="btn fd-more" onClick={choose}>Pick one for me</button>}<button type="button" className="btn btn-career" onClick={() => setSide({ add: 'wishlist' })}>Add a book</button></span></header>
        {!next.length && !paused.length && <p className="wk-quiet">Nothing waiting. Add one the next time somebody recommends something.</p>}
        {chosen && <div className="bk-pick" role="status"><Cover book={chosen} /><p><small>How about</small><b>{chosen.title}</b><span>{chosen.author}</span></p><span><button type="button" className="btn btn-career" disabled={busy} onClick={() => { move(chosen, 'reading'); setPick(null) }}>Start it</button>{next.length > 1 && <button type="button" className="wk-link" onClick={choose}>Another one</button>}<button type="button" className="wk-link" onClick={() => setPick(null)}>Not now</button></span></div>}
        <div className="bk-shelf">
          {paused.map(b => <article key={b.id}><button type="button" onClick={() => setSide({ id: b.id })}><Cover book={b} /><b>{b.title}</b><small>{b.author}</small></button><button type="button" className="wk-link" disabled={busy} onClick={() => move(b, 'reading')}>Paused. Carry on</button></article>)}
          {(all ? next : next.slice(0, FEW)).map(b => <article key={b.id}><button type="button" onClick={() => setSide({ id: b.id })}><Cover book={b} /><b>{b.title}</b><small>{b.author}</small></button><button type="button" className="wk-link" disabled={busy} aria-label={`Start ${b.title}`} onClick={() => move(b, 'reading')}>Start it</button></article>)}
        </div>
        {next.length > FEW && <button type="button" className="wk-link" onClick={() => setAll(x => !x)}>{all ? 'Show fewer' : `Show all ${next.length}`}</button>}
      </section>}

      {years.map(([y, list]) => <section key={y}><header className="bk-bar"><h2>{y === 'Before' ? 'Read before' : `Read in ${y}`} <i>{list.length}</i></h2></header>
        <div className="bk-shelf">{list.map(b => <article key={b.id}><button type="button" onClick={() => setSide({ id: b.id })}><Cover book={b} /><b>{b.title}</b><small>{b.author}</small>{b.finished_at && <small>{format(parseISO(b.finished_at), 'd MMMM')}</small>}</button>{b.rating ? <Stars on={b.rating} /> : <button type="button" className="wk-link" onClick={() => setSide({ id: b.id })}>Rate it</button>}{b.review && <p>{b.review}</p>}</article>)}</div>
      </section>)}

      {side?.add && <AddBook books={books} start={side.add} onAdd={shelf.add} onClose={() => setSide(null)} />}
      {open && <Book key={open.id} book={open} userId={user.id} finished={side.finished} onChange={change(open)} onRemove={() => shelf.remove(open.id)} onClose={() => setSide(null)} />}
    </div>
  )
}
