import { useRef, useState } from 'react'
import { STATES, iso, moveTo, quarterOf } from '../../lib/books'
import { uploadPicture } from '../../lib/pictures'
import { useAutosave } from '../../hooks/useAutosave'
import { useSave } from '../../hooks/useSave'
import { Side } from '../money/bits'
import { Chips } from '../food/bits'
import PictureLink from '../food/PictureLink'
import About from './About'
import { Cover, PageNow, Stars } from './bits'

function Words({ label, value, hint, rows, save }) {
  const t = useAutosave(value, save)
  return <label className="bk-words"><span>{label}<i role="status">{t.state}</i></span><textarea rows={rows} value={t.text} placeholder={hint} onChange={e => t.change(e.target.value)} onBlur={t.flush} /></label>
}

// Everything about one book.
export default function Book({ book, userId, finished, then, onThen, onChange, onRemove, onClose }) {
  const { busy, note, run } = useSave(), [sure, setSure] = useState(false), [link, setLink] = useState(false), photo = useRef(), done = book.status === 'completed', today = iso(new Date())
  const put = patch => run(() => onChange(patch))
  const picture = file => run(async () => { const { url } = await uploadPicture(userId, file, 'books', 900); await onChange({ cover_url: url }); setLink(false) })
  const day = (key, v) => { if (!v || v > today) return; put(key === 'finished_at' ? { finished_at: v, quarter: quarterOf(v) } : { started_at: v }) }
  return (
    <Side title={finished ? 'You finished it' : 'Book'} onClose={onClose}>
      <div className="bk-book">
        <div className="bk-top"><Cover book={book} /><div><h2>{book.title}</h2><p className="wk-quiet">{book.author}</p>
          <p className="bk-pic"><button type="button" className="wk-link" disabled={busy} onClick={() => photo.current.click()}>{book.cover_url ? 'Change cover' : 'Add a cover'}</button><button type="button" className="wk-link" aria-expanded={link} onClick={() => setLink(x => !x)}>Paste a picture link</button></p></div></div>
        <input ref={photo} type="file" accept="image/*" hidden onChange={e => { if (e.target.files[0]) picture(e.target.files[0]); e.target.value = '' }} />
        {link && <PictureLink busy={busy} onPick={picture} />}
        {done && <section><h3>How was it?</h3><Stars on={book.rating || 0} size={32} pick={rating => put({ rating })} /></section>}
        {!finished && <Chips label="Where it is" options={STATES} on={book.status} pick={s => s !== book.status && put(moveTo(book, s))} />}
        {note}
        {finished && then && <div className="bk-then"><Cover book={then} /><p><small>Next on your plan</small><b>{then.title}</b></p><button type="button" className="btn btn-career" disabled={busy} onClick={onThen}>Start it</button></div>}
        {['reading', 'paused'].includes(book.status) && <PageNow book={book} onSave={put} />}
        {!finished && <About book={book} onChange={onChange} />}
        {done && <Words label="What I’m taking from it" rows={4} hint="One line is plenty" value={book.review} save={t => onChange({ review: t.trim() || null })} />}
        <Words label="Notes" rows={5} hint={book.status === 'wishlist' ? 'Who told you about it, or why you want to read it' : 'Lines you liked, thoughts to keep'} value={book.notes} save={t => onChange({ notes: t.trim() || null })} />
        {book.status !== 'wishlist' && <div className="bk-days"><label>Started<input type="date" max={book.finished_at || today} value={book.started_at || ''} disabled={busy} onChange={e => day('started_at', e.target.value)} /></label>{done && <label>Finished<input type="date" min={book.started_at || undefined} max={today} value={book.finished_at || ''} disabled={busy} onChange={e => day('finished_at', e.target.value)} /></label>}</div>}
        <footer><button type="button" className="btn btn-career" onClick={onClose}>Done</button>{!finished && (sure ? <button type="button" className="wk-link mo-danger" disabled={busy} onClick={() => run(async () => { await onRemove(); onClose() })}>Yes, remove it and its notes</button> : <button type="button" className="wk-link" onClick={() => setSure(true)}>Remove</button>)}</footer>
      </div>
    </Side>
  )
}
