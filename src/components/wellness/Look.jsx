import { useRef, useState } from 'react'
import { addDays, addWeeks, differenceInCalendarDays, format, parseISO } from 'date-fns'
import { ImagePlus, X } from 'lucide-react'
import { KINDS, iso, wearing } from '../../lib/wellness'
import { uploadPicture } from '../../lib/pictures'
import { useSave } from '../../hooks/useSave'
import PictureLink from '../food/PictureLink'
import { Chips } from '../food/bits'
import { Side } from '../money/bits'

const LASTS = [[0, 'Just that day'], [1, '1 week'], [2, '2 weeks'], [4, '4 weeks'], [6, '6 weeks'], [8, '8 weeks']], MOST = 6
const nice = d => format(parseISO(d), 'EEEE d MMMM')

// Plan a hairstyle, a set of nails, anything you'd want a picture of.
export function LookForm({ look, day, me, onSave, onClose }) {
  const [f, setF] = useState({ title: look?.title || '', kind: look?.kind || 'Hair', starts: look ? look.starts || '' : day || '', ends: look?.ends || '', pictures: look?.pictures || [], note: look?.note || '' })
  const { busy, note, run } = useSave(), [link, setLink] = useState(false), own = useRef(null), set = patch => setF(x => ({ ...x, ...patch })), full = f.pictures.length >= MOST
  const add = files => run(async () => { for (const file of files.slice(0, MOST - f.pictures.length)) { const { url } = await uploadPicture(me, file, 'looks', 1400); setF(x => ({ ...x, pictures: [...x.pictures, url] })) } setLink(false) })
  const weeks = f.starts && f.ends ? differenceInCalendarDays(parseISO(f.ends), parseISO(f.starts)) / 7 : 0
  const start = starts => set({ starts, ends: starts && f.starts && f.ends ? iso(addDays(parseISO(starts), differenceInCalendarDays(parseISO(f.ends), parseISO(f.starts)))) : '' })
  const save = e => { e.preventDefault(); run(async () => { await onSave({ title: f.title.trim(), kind: f.kind, starts: f.starts || null, ends: (f.starts && f.ends) || null, pictures: f.pictures, note: f.note.trim() || null }); onClose() }) }
  return (
    <Side title={look ? 'Edit look' : f.starts ? 'Plan a look' : 'Save an idea'} onClose={onClose}>
      <form className="fd-form bc-form" onSubmit={save}>
        <div className="bc-pics">{f.pictures.map(u => <span key={u}><img src={u} alt="" /><button type="button" aria-label="Take this picture off" onClick={() => set({ pictures: f.pictures.filter(x => x !== u) })}><X size={15} /></button></span>)}{!full && <button type="button" className="bc-add" disabled={busy} aria-label="Add your photo" onClick={() => own.current.click()}><ImagePlus size={24} /></button>}</div>
        {!full && <p className="bc-links"><button type="button" className="wk-link" disabled={busy} onClick={() => own.current.click()}>{busy ? 'Adding…' : 'Add your photo'}</button><button type="button" className="wk-link" disabled={busy} aria-expanded={link} onClick={() => setLink(!link)}>Paste a picture or Pinterest link</button></p>}
        {link && !full && <PictureLink busy={busy} onPick={file => add([file])} />}
        <input ref={own} type="file" accept="image/*" multiple hidden onChange={e => { add([...e.target.files]); e.target.value = '' }} />
        <label>Name<input required maxLength={80} placeholder="Knotless braids" value={f.title} onChange={e => set({ title: e.target.value })} /></label>
        <div><p>Kind</p><Chips label="Kind" options={KINDS.map(([k]) => [k, k])} on={f.kind} pick={kind => set({ kind })} /></div>
        <label>When<input type="date" value={f.starts} onChange={e => start(e.target.value)} /><small>Leave it empty to keep it as an idea.</small></label>
        {f.starts && <div><p>How long you’ll have it</p><Chips label="How long you’ll have it" options={LASTS} on={LASTS.some(([n]) => n === weeks) ? weeks : null} pick={n => set({ ends: n ? iso(addWeeks(parseISO(f.starts), n)) : '' })} /><label className="bc-until">Or until<input type="date" min={f.starts} value={f.ends} onChange={e => set({ ends: e.target.value })} /></label></div>}
        <label>Notes<textarea rows={3} maxLength={1000} placeholder="Hair to buy, who’s doing it, what time" value={f.note} onChange={e => set({ note: e.target.value })} /></label>
        {note}<footer><button className="btn btn-career" disabled={busy || !f.title.trim()}>Save</button><button type="button" className="wk-link" onClick={onClose}>Cancel</button></footer>
      </form>
    </Side>
  )
}

export function LookCard({ look, today, onSave, onEdit, onAgain, onDelete, onClose }) {
  const [sure, setSure] = useState(false), { busy, note, run } = useSave(), w = wearing(look, today)
  return (
    <Side title={look.title} onClose={onClose}>
      <div className="fd-recipe bc-card">
        {look.pictures.length > 0 && <div className={`bc-show n${Math.min(look.pictures.length, 3)}`}>{look.pictures.map(u => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt={look.title} /></a>)}</div>}
        <p className="bc-when">{!look.starts ? 'An idea for now' : look.ends ? `${nice(look.starts)} to ${nice(look.ends)}` : nice(look.starts)}</p>
        <p className="wk-quiet">{[look.kind, w && w[0].toLowerCase() + w.slice(1)].filter(Boolean).join(', ')}</p>
        {look.note && <p className="we-text">{look.note}</p>}
        {!look.starts && <label className="bc-pick">Give it a day<input type="date" min={today} disabled={busy} onChange={e => { const starts = e.target.value; if (starts >= today) run(() => onSave({ starts }, look.id)) }} /></label>}
        {note}
        <footer><button type="button" className="btn fd-more" onClick={onEdit}>Edit</button>{look.starts && ((look.ends || look.starts) < today ? <button type="button" className="wk-link" onClick={onAgain}>Plan it again</button> : <button type="button" className="wk-link" disabled={busy} onClick={() => run(async () => { await onSave({ starts: null, ends: null }, look.id); onClose() })}>Back to ideas</button>)}{sure ? <button type="button" className="wk-link mo-danger" disabled={busy} onClick={() => run(async () => { await onDelete(look.id); onClose() })}>Yes, delete it for good</button> : <button type="button" className="wk-link" onClick={() => setSure(true)}>Delete</button>}</footer>
      </div>
    </Side>
  )
}
