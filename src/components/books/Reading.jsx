import { format, parseISO } from 'date-fns'
import { INK, pctOf } from '../../lib/books'
import { useAutosave } from '../../hooks/useAutosave'
import Ring from '../ui/Ring'
import { Cover, PageNow } from './bits'

// The book on the go is the top of the page.
export function Now({ book, busy, onChange, onFinish, onPause, onOpen }) {
  const pct = pctOf(book)
  return (
    <header className="wk-head bk-head">
      <button type="button" className="bk-shut" aria-label={`Open ${book.title}`} onClick={onOpen}><Cover book={book} /></button>
      <div className="bk-about">
        <p>{book.started_at ? `Reading since ${format(parseISO(book.started_at), 'd MMMM')}` : 'Reading now'}</p>
        <div><h1>{book.title}</h1>{book.author && <p>{book.author}</p>}</div>
        <div className="bk-acts"><PageNow book={book} onSave={onChange} /><span><button type="button" className="btn bk-main" disabled={busy} onClick={onFinish}>I finished it</button><button type="button" className="bk-plain" disabled={busy} onClick={onPause}>Pause</button></span></div>
      </div>
      {pct != null && <div className="bk-far"><Ring pct={pct} size={148} />{book.page < book.pages && <p>{book.pages - book.page} pages to go</p>}</div>}
    </header>
  )
}

export function Notes({ book, onChange }) {
  const notes = useAutosave(book.notes, t => onChange({ notes: t.trim() || null }))
  return <article className="mo-card wide bk-notes"><label htmlFor="bk-notes"><h2>Notes on {book.title}</h2><i role="status">{notes.state}</i></label><textarea id="bk-notes" value={notes.text} onChange={e => notes.change(e.target.value)} onBlur={notes.flush} placeholder="A line you liked, or a thought to keep" /></article>
}

export const Also = ({ book, onOpen }) => { const pct = pctOf(book); return <button type="button" className="bk-also" onClick={onOpen}><Cover book={book} /><span><b>{book.title}</b><small>{book.author}</small></span>{pct != null ? <Ring pct={pct} cat={INK} size={64} /> : <u>Add your page</u>}</button> }
