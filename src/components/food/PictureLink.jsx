import { useState } from 'react'
import { readPictureLink } from '../../lib/claude'
import { toFile } from '../../lib/pictures'
import { useSave } from '../../hooks/useSave'

// Paste a picture's address and it's copied in, so it stays even if the site takes it down.
export default function PictureLink({ busy, onPick }) {
  const [link, setLink] = useState(''), { busy: getting, note, run } = useSave()
  const go = (text = link) => { const t = text.trim(); if (!t || getting || busy) return; run(async () => {
    const own = t.match(/^data:(image\/(?:jpeg|png|webp|gif|avif));base64,([a-z0-9+/=\s]+)$/i) // some pictures are copied whole, not as a link
    const got = own ? { picture: { type: own[1].toLowerCase(), data: own[2].replace(/\s/g, '') } } : /^data:|^blob:/i.test(t) ? { error: 'That copied part of a page, not a link. Save the picture and add it as a photo.' } : await readPictureLink(t)
    if (!got.picture) throw new Error(got.error || 'There’s no picture at that link.')
    onPick(toFile(got.picture))
  }) }
  return (
    <div className="fd-find">
      <p><input autoFocus inputMode="url" autoCapitalize="none" aria-label="Picture link" placeholder="Paste a picture link" value={link} onChange={e => setLink(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); go() } }} onPaste={e => { const file = [...e.clipboardData.files].find(x => x.type.startsWith('image/')); if (file) { e.preventDefault(); if (!busy) onPick(file); return } const t = e.clipboardData.getData('text'); if (!link && /^(https?:|data:image)/i.test(t.trim())) { e.preventDefault(); setLink(t.slice(0, 200)); go(t) } }} /><button type="button" className="btn fd-more" disabled={getting || busy || !link.trim()} onClick={() => go()}>{getting ? 'Getting it…' : 'Use it'}</button></p>
      {note}
      <p className="wk-quiet">Press and hold a picture, or right-click it, then copy it or its address.</p>
    </div>
  )
}
