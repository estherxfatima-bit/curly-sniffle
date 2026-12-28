import { useEffect, useState } from 'react'
import { findRecipePictures } from '../../lib/claude'
import { toFile } from '../../lib/pictures'

// Up to four free pictures for a dish. Change the words to see others.
export default function PickPicture({ name, busy, onPick }) {
  const [words, setWords] = useState(name), [asked, setAsked] = useState(name), [got, setGot] = useState({ for: null, list: [] })
  useEffect(() => {
    let live = true
    findRecipePictures(asked).then(r => r.pictures || [], () => []).then(list => { if (live) setGot({ for: asked, list }) })
    return () => { live = false }
  }, [asked])
  const ready = got.for === asked, go = () => { if (words.trim()) setAsked(words.trim()) }
  return (
    <div className="fd-find">
      <div className="fd-found">{ready ? got.list.map((p, i) => <button type="button" key={i} disabled={busy} aria-label={`Use picture ${i + 1}`} onClick={() => onPick(toFile(p))}><img src={`data:${p.type};base64,${p.data}`} alt="" /></button>) : [1, 2, 3, 4].map(n => <i key={n} />)}</div>
      {ready && !got.list.length && <p className="wk-quiet">Nothing came up. Try fewer words, such as “soup”.</p>}
      <p><input aria-label="Search for a picture of" maxLength={80} value={words} onChange={e => setWords(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); go() } }} /><button type="button" className="btn fd-more" disabled={!ready || !words.trim()} onClick={go}>{ready ? 'Search' : 'Looking…'}</button></p>
    </div>
  )
}
