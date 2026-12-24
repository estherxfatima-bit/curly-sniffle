import { useState } from 'react'
import { ImagePlus } from 'lucide-react'
import { FolderShape } from '../business/Folder'
import { PATTERNS, PLAINS, colourOf, isPhoto, patternCover, patternOf, patternUrl } from '../../lib/folders'
import { uploadPicture } from '../../lib/pictures'

// A topic's folder: the same flat folders as Business, in a colour, a pattern or a photo.
export default function TopicFolder({ id, cover }) {
  const topic = { id, cover }
  return isPhoto(cover) ? <FolderShape image={cover} /> : <FolderShape image={patternUrl(patternOf(topic))} color={colourOf(patternOf(topic))} />
}

export function FolderPicker({ id, cover, userId, onPick }) {
  const chosen = isPhoto(cover) ? '' : patternOf({ id, cover })
  const [own, setOwn] = useState(colourOf(chosen) || '#d96f8b')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const pick = async c => { try { await onPick(c); setProblem('') } catch (e) { setProblem(e.message) } }
  async function upload(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    try { const { url } = await uploadPicture(userId, file, 'folders', 900); await onPick(url); setProblem('') } catch (err) { setProblem(err.message) }
    setBusy(false)
  }
  return (
    <div className="learn-folder-pick">
      <div className="business-folder-edit"><TopicFolder id={id} cover={cover} /><label className="btn btn-sm btn-learn"><ImagePlus size={14} /> {busy ? 'Uploading…' : 'Use your own photo'}<input type="file" accept="image/*" disabled={busy} onChange={upload} /></label></div>
      <div className="business-folder-picks" role="group" aria-label="Folder colour or pattern">
        {[...PLAINS, ...PATTERNS].map(([p, label]) => <button type="button" key={p} aria-pressed={chosen === p} onClick={() => pick(patternCover(p))}><FolderShape image={patternUrl(p)} color={p} />{label}</button>)}
        <label className={colourOf(chosen) && !PLAINS.some(([p]) => p === chosen) ? 'chosen' : ''}><FolderShape color={own} />Any colour<input type="color" value={own} onChange={e => setOwn(e.target.value)} onBlur={() => own !== chosen && pick(patternCover(own))} /></label>
      </div>
      {problem && <p className="look-problem" role="alert">{problem}</p>}
    </div>
  )
}
