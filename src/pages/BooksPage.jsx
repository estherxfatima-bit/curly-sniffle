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
import { INK, moveTo, shelves } from '../lib/books'
import Ring from '../components/ui/Ring'
import { Also, Notes, Now } from '../components/books/Reading'
import Book from '../components/books/Book'
import AddBook from '../components/books/AddBook'
import { Could, Plan } from '../components/books/Next'
import Suggest from '../components/books/Suggest'
import Friends from '../components/books/Friends'
import SharePanel from '../components/partners/SharePanel'
import { tellPartner, useShares } from '../hooks/useShares'
import { Cover, Stars } from '../components/books/bits'

export default function BooksPage() {
  const { user } = useAuth(), shares = useShares(user.id, 'books'), shelf = useBooks(user), { books } = shelf, kept = useStored(user.id, 'books'), aims = kept.value?.[0]?.aims || {}, { busy, note, run } = useSave()
  const [side, setSide] = useState(null), [aiming, setAiming] = useState(null), [suggesting, setSuggesting] = useState(false)
  if (!books) return <div className="wk bk"><p className="wk-empty">{shelf.failed ? <>Your books didn’t load. <button className="wk-link" onClick={shelf.refresh}>Try again</button></> : 'Loading…'}</p></div>

  const { reading, paused, next, years } = shelves(books), now = new Date(), year = now.getFullYear(), read = years.find(([y]) => y === String(year))?.[1].length || 0
  // In December, a new aim is for the year that's coming.
  const aim = aims[year], ahead = now.getMonth() === 11 && !aim ? year + 1 : year, open = side?.id && books.find(b => b.id === side.id), [top, ...also] = reading
  const could = [...paused, ...next], plan = (kept.value?.[0]?.plan || []).map(id => could.find(b => b.id === id)).filter(Boolean), rest = could.filter(b => !plan.includes(b)), first = plan[0]
  const change = b => patch => shelf.change(b.id, patch), move = (b, s) => run(() => shelf.change(b.id, moveTo(b, s)))
  const finish = b => run(async () => { await shelf.change(b.id, moveTo(b, 'completed')); setSide({ id: b.id, finished: true }) })
  const keep = async patch => { if (kept.value === undefined) throw new Error('That didn’t save. Refresh the page and try again.'); await kept.save([{ ...kept.value[0], ...patch }]) }
  const begin = b => run(async () => { await shelf.change(b.id, moveTo(b, 'reading')); if (plan.includes(b)) await keep({ plan: plan.filter(x => x !== b).map(x => x.id) }) })
  const setPlan = list => run(() => keep({ plan: list.map(b => b.id) })), swap = (i, by) => { const l = [...plan]; [l[i], l[i + by]] = [l[i + by], l[i]]; setPlan(l) }
  const setAim = e => { e.preventDefault(); const n = Number(aiming) || null; run(async () => { await keep({ aims: { ...aims, [ahead]: n } }); setAiming(null) }) }

  return (
    <div className="wk mo bk">
      {top ? <Now key={top.id} book={top} busy={busy} onChange={p => run(() => change(top)(p))} onFinish={() => finish(top)} onPause={() => move(top, 'paused')} onOpen={() => setSide({ id: top.id })} />
        : first ? <header className="wk-head bk-head"><button type="button" className="bk-shut" aria-label={`Open ${first.title}`} onClick={() => setSide({ id: first.id })}><Cover book={first} /></button>
          <div className="bk-about"><p>Next on your plan</p><div><h1>{first.title}</h1><p>{first.author}</p></div><div className="bk-acts"><span><button type="button" className="btn bk-main" disabled={busy} onClick={() => begin(first)}>Start it</button></span></div></div></header>
        : <header className="wk-head bk-head none"><div><p>Books</p><div><h1>What’s next to read?</h1><p>{could.length ? 'Choose one from the books below.' : 'Add the book you’re on, or one you’d like to read.'}</p></div>
          {!could.length && <div className="bk-acts"><span><button type="button" className="btn bk-main" onClick={() => setSide({ add: 'reading' })}>Add a book</button></span></div>}</div></header>}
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

      {could.length > 0 && kept.value !== undefined && <Plan list={plan} busy={busy} onMove={swap} onOff={b => setPlan(plan.filter(x => x !== b))} onStart={begin} onOpen={b => setSide({ id: b.id })} />}
      {books.length > 0 && <Could list={rest} busy={busy} onPlan={b => setPlan([...plan, b])} onStart={begin} onOpen={b => setSide({ id: b.id })} onAdd={() => setSide({ add: 'wishlist' })} onSuggest={() => setSuggesting(true)} />}

      {shares.partners.length > 0 && <Friends books={books} shares={shares} onAdd={shelf.add} onShare={() => setSide({ sharing: true })} />}

      {years.map(([y, list]) => <section key={y}><header className="bk-bar"><h2>{y === 'Before' ? 'Read before' : `Read in ${y}`} <i>{list.length}</i></h2></header>
        <div className="bk-shelf">{list.map(b => <article key={b.id}><button type="button" onClick={() => setSide({ id: b.id })}><Cover book={b} /><b>{b.title}</b><small>{b.author}</small>{b.finished_at && <small>{format(parseISO(b.finished_at), 'd MMMM')}</small>}</button>{b.rating ? <Stars on={b.rating} /> : <button type="button" className="wk-link" onClick={() => setSide({ id: b.id })}>Rate it</button>}{b.review && <p>{b.review}</p>}</article>)}</div>
      </section>)}

      {suggesting && <Suggest books={books} onAdd={shelf.add} onClose={() => setSuggesting(false)} />}
      {side?.sharing && <SharePanel title="Share my books" shares={shares} seeing="Can see your books"
        says="They’ll see what you’re reading, what you want to read and what you’ve finished, and can add any of it to their own page. Your notes, ratings and thoughts stay private."
        onShared={id => tellPartner(user, id, mine => ({ type: 'book_share', title: `${mine} shared their books with you`, body: 'See what they’re reading, and add any you fancy to your own page', link: '/books', source_id: `books:${id}:${Date.now()}` }))} onClose={() => setSide(null)} />}
      {side?.add && <AddBook books={books} start={side.add} onAdd={shelf.add} onClose={() => setSide(null)} />}
      {open && <Book key={open.id} book={open} userId={user.id} finished={side.finished} then={first} onThen={() => { begin(first); setSide(null) }} onChange={change(open)} onRemove={() => shelf.remove(open.id)} onClose={() => setSide(null)} />}
    </div>
  )
}
