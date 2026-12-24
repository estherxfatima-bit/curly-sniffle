import { useRef, useState } from 'react'
import { FileText, Image, ImagePlus, Link2, X } from 'lucide-react'
import { table, webLink, write } from '../../lib/learning'
import { uploadPicture } from '../../lib/pictures'

const isPicture = f => f.type === 'image' && webLink(f.url)

// What's pinned to a note: pictures you can see, and links.
export default function Attachments({ step, files, userId, onChange }) {
  const [link, setLink] = useState(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const picker = useRef(null)
  const pin = async file => { const made = await write(table('attachments').insert({ step_id: step.id, ...file }).select().single()); onChange(f => [...f, made]) }

  async function addLink(e) {
    e.preventDefault()
    const url = webLink(link)
    if (!url) return setProblem("That doesn't look like a web address.")
    try { await pin({ type: /\.pdf($|\?)/i.test(url) ? 'pdf' : 'url', url, display_name: '' }); setLink(null); setProblem('') } catch (err) { setProblem(err.message) }
  }
  async function addPictures(list) {
    setBusy(true); setProblem('')
    for (const f of list) try { const { url } = await uploadPicture(userId, f, 'learning', 1600); await pin({ type: 'image', url, display_name: '' }) } catch (err) { setProblem(err.message) }
    setBusy(false)
  }
  async function remove(id) { try { await write(table('attachments').delete().eq('id', id)); onChange(f => f.filter(x => x.id !== id)); setProblem('') } catch (err) { setProblem(err.message) } }
  const name = f => f.display_name || f.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')

  return (
    <div className="learn-pins" onPaste={e => { const l = [...e.clipboardData.files].filter(f => f.type.startsWith('image/')); if (l.length) { e.preventDefault(); addPictures(l) } }}>
      {files.some(isPicture) && <div className="learn-pictures">{files.filter(isPicture).map(f => <figure key={f.id}><a href={webLink(f.url)} target="_blank" rel="noreferrer"><img src={webLink(f.url)} alt={f.display_name || ''} /></a><button onClick={() => remove(f.id)} aria-label="Remove this picture"><X size={13} /></button></figure>)}</div>}
      <div className="learn-files">
        {files.filter(f => !isPicture(f)).map(f => {
          const Icon = { image: Image, pdf: FileText }[f.type] || Link2
          return <span key={f.id}><a href={webLink(f.url) || undefined} target="_blank" rel="noreferrer"><Icon size={14} /><i>{name(f)}</i></a><button onClick={() => remove(f.id)} aria-label={`Remove ${name(f)}`}><X size={13} /></button></span>
        })}
        {link === null
          ? <><button className="learn-chip" disabled={busy} onClick={() => picker.current.click()}><ImagePlus size={15} /> {busy ? 'Adding…' : 'Add pictures'}</button><button className="learn-chip" onClick={() => setLink('')}><Link2 size={15} /> Add a link</button></>
          : <form onSubmit={addLink}><input autoFocus aria-label="Web address" value={link} onChange={e => setLink(e.target.value)} placeholder="Paste a link" /><button className="btn btn-sm btn-learn">Add</button><button type="button" className="btn btn-sm btn-ghost" onClick={() => { setLink(null); setProblem('') }}>Cancel</button></form>}
      </div>
      {problem && <p className="look-problem" role="alert">{problem}</p>}
      <input ref={picker} type="file" accept="image/*" multiple hidden onChange={e => { const l = [...e.target.files]; e.target.value = ''; addPictures(l) }} />
    </div>
  )
}
