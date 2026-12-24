import { useRef, useState } from 'react'
import { format } from 'date-fns'
import { supabase } from '../../lib/supabase'
import { uploadPicture } from '../../lib/pictures'
import { useLook } from '../../hooks/useLook'

const FRAMES = [['half', 'Half'], ['full', 'Full'], ['none', 'No picture']]

// The top of the dashboard: big type on colour. Your own picture takes half of
// it, or fills it with the words on top.
export default function LookHeader({ user, imageUrl, onUpdate, greeting }) {
  const { choice, save } = useLook()
  const file = useRef(null)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  const [problem, setProblem] = useState('')
  const wanted = FRAMES.some(([id]) => id === choice.header) ? choice.header : 'half'
  const frame = imageUrl ? wanted : 'none'
  const [title, detail] = greeting.split(' — ')

  async function add(e) {
    const picked = e.target.files?.[0]
    e.target.value = ''
    if (!picked) return
    setBusy(true); setProblem('')
    try {
      const { url } = await uploadPicture(user.id, picked, 'header', 2000)
      const { error } = await supabase.from('profiles').upsert({ id: user.id, image_url: url }, { onConflict: 'id' })
      if (error) throw new Error("The picture uploaded but couldn't be set as your header. Try again.")
      onUpdate(url)
      if (await save({ header: wanted === 'none' ? 'half' : wanted })) throw new Error("Your picture is saved, but the header couldn't switch to it. Try again.")
    } catch (err) { setProblem(err.message) } finally { setBusy(false) }
  }
  async function show(header) {
    setProblem(await save({ header }) ? "That didn't save. Try again." : '')
  }

  return (
    <>
      <header className={`look-header ${frame}`}>
        <div className="look-panel">
          <p>{format(new Date(), 'EEEE d MMMM')}</p>
          <div><h1>{title}</h1>{detail && <p>{detail}</p>}</div>
        </div>
        <div className="look-picture">
          {frame !== 'none' && <img src={imageUrl} alt="" />}
          <div className="look-picture-buttons">
            <button aria-expanded={open} onClick={() => setOpen(!open)}>{busy ? 'Uploading…' : open ? 'Done' : 'Picture'}</button>
            {open && <>
              <button onClick={() => file.current.click()} disabled={busy}>{imageUrl ? 'Upload another' : 'Upload'}</button>
              {imageUrl && FRAMES.map(([id, name]) => <button key={id} aria-pressed={frame === id} onClick={() => show(id)}>{name}</button>)}
            </>}
          </div>
        </div>
        <input ref={file} type="file" accept="image/*" hidden onChange={add} />
      </header>
      {problem && <p className="look-problem" role="alert">{problem}</p>}
    </>
  )
}
