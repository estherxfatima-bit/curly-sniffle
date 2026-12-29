import { useRef, useState } from 'react'
import { uploadPicture } from '../../lib/pictures'
import { useSave } from '../../hooks/useSave'
import { Side } from '../money/bits'
import PickPicture from './PickPicture'
import PictureLink from './PictureLink'

// Goes through the recipes with no picture, one at a time.
export default function AddPictures({ list, me, saveMeal, onClose }) {
  const [todo] = useState(list), [at, setAt] = useState(0), [link, setLink] = useState(false), { busy, note, run } = useSave(), own = useRef(null), meal = todo[at]
  const use = file => run(async () => { await saveMeal({ image_url: (await uploadPicture(me, file, 'recipes', 1200, 'meal-images')).url }, meal.id); setAt(n => n + 1) })
  return (
    <Side title="Add pictures" onClose={onClose}>
      {meal ? <div className="fd-pics">
        <p className="wk-quiet">{at + 1} of {todo.length}</p><h2>{meal.name}</h2>
        {link ? <PictureLink key={meal.id} busy={busy} onPick={use} /> : <PickPicture key={meal.id} name={meal.name} busy={busy} onPick={use} />}
        {note}
        <footer><button type="button" className="btn fd-more" disabled={busy} onClick={() => own.current.click()}>Use my own photo</button><button type="button" className="wk-link" onClick={() => setLink(!link)}>{link ? 'Find pictures for me' : 'Paste a link instead'}</button><button type="button" className="wk-link" disabled={busy} onClick={() => setAt(at + 1)}>Skip</button></footer>
        <input ref={own} type="file" accept="image/*" hidden onChange={e => { if (e.target.files[0]) use(e.target.files[0]); e.target.value = '' }} />
      </div> : <div className="fd-pics"><h2>That’s all of them</h2><button type="button" className="btn btn-career" onClick={onClose}>Done</button></div>}
    </Side>
  )
}
