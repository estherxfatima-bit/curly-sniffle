import { useRef, useState } from 'react'
import { format } from 'date-fns'
import { supabase } from '../../lib/supabase'
import { uploadPicture } from '../../lib/pictures'
import { useLook } from '../../hooks/useLook'

// The top of the dashboard in one of the looks: big type on colour, beside
// your own picture or the look's print.
export default function LookHeader({ user, imageUrl, onUpdate, greeting }) {
  const { look, choice, save } = useLook()
  const file = useRef(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const photo = imageUrl && choice.header === 'photo'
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
      if (await save({ header: 'photo' })) throw new Error("Your picture is saved, but the header couldn't switch to it. Try again.")
    } catch (err) { setProblem(err.message) } finally { setBusy(false) }
  }
  async function show(header) {
    setProblem(await save({ header }) ? "That didn't save. Try again." : '')
  }

  return (
    <>
      <header className={`look-header ${photo ? 'with-photo' : ''}`}>
        <div className="look-panel">
          <p>{format(new Date(), 'EEEE d MMMM')}</p>
          <div><h1>{title}</h1>{detail && <p>{detail}</p>}</div>
        </div>
        <div className="look-picture">
          {photo ? <img src={imageUrl} alt="" /> : <i className="look-print" />}
          <div className="look-picture-buttons">
            <button onClick={() => file.current.click()} disabled={busy}>{busy ? 'Uploading…' : imageUrl ? 'Upload another picture' : 'Upload a picture'}</button>
            {imageUrl && <button onClick={() => show(photo ? 'print' : 'photo')}>{photo ? look.print ? 'Use the print' : 'Take my picture off' : 'Use my picture'}</button>}
          </div>
        </div>
        {photo && <i className="look-print look-slab" />}
        <input ref={file} type="file" accept="image/*" hidden onChange={add} />
      </header>
      {problem && <p className="look-problem" role="alert">{problem}</p>}
    </>
  )
}
