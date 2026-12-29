import { useRef, useState } from 'react'
import { ImagePlus } from 'lucide-react'
import { EFFORT, SLOTS, cap, guessEffort, isLink } from '../../lib/food'
import { readRecipe, readRecipeLink } from '../../lib/claude'
import { toFile, uploadPicture } from '../../lib/pictures'
import { num, useSave } from '../../hooks/useSave'
import { Side } from '../money/bits'
import { Chips } from './bits'
import PickPicture from './PickPicture'
import PictureLink from './PictureLink'

const lines = t => t.split('\n').map(s => s.trim()).filter(Boolean)
const shrink = file => new Promise((done, stop) => { // small enough to read, whatever the phone made
  const img = new Image(), src = URL.createObjectURL(file)
  img.onload = () => { const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(src); done({ type: 'image/jpeg', data: c.toDataURL('image/jpeg', .85).split(',')[1] }) }
  img.onerror = () => { URL.revokeObjectURL(src); stop(new Error('That picture won’t open. Try a screenshot, JPG or PNG.')) }
  img.src = src
})
const FIGURES = [['kcal', 'Calories'], ['protein', 'Protein, g'], ['carbs', 'Carbs, g'], ['fat', 'Fat, g'], ['fibre', 'Fibre, g']]
const figures = n => { const on = Object.entries(n || {}).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, Number(v)]); return on.length ? Object.fromEntries(on) : null }
const blank = { name: '', meals: [], effort: null, minutes: '', serves: '', keeps_days: 2, ingredients: '', extras: '', steps: '', source_url: null, image_url: null, nutrition: {} }
const fromMeal = m => ({ ...blank, ...m, nutrition: m.nutrition || {}, minutes: m.minutes ?? '', serves: m.serves ?? '', ingredients: (m.ingredients || []).join('\n'), extras: (m.extras || []).join('\n'), steps: (m.steps || []).join('\n') })

// Adding or changing a recipe. The first box takes a link, a caption, or just a name.
export default function EditRecipe({ meal, userId, saveMeal, onSaved, onClose }) {
  const [form, setForm] = useState(meal ? fromMeal(meal) : null), [text, setText] = useState(''), [doing, setDoing] = useState(''), [tell, setTell] = useState(''), [choices, setChoices] = useState(null)
  const { busy, note, run } = useSave(), shot = useRef(null), photo = useRef(null), set = patch => setForm(f => ({ ...f, ...patch }))

  const fill = (card, more = {}) => {
    const list = x => (Array.isArray(x) ? x.filter(s => typeof s === 'string') : []), ingredients = list(card.ingredients), steps = list(card.steps)
    setForm({ ...blank, name: String(card.name || '').slice(0, 120), meals: list(card.meals).filter(m => SLOTS.includes(m)), minutes: card.minutes || '', serves: card.serves || '', ingredients: ingredients.join('\n'), extras: list(card.extras).join('\n'), steps: steps.join('\n'), effort: guessEffort({ minutes: card.minutes, steps, ingredients }), nutrition: Object.fromEntries(FIGURES.map(([k]) => [k, Math.round(Number(card.nutrition?.[k])) || '']).filter(([, v]) => v)), ...more })
    setTell([ingredients.some(i => /^about /i.test(i)) && 'Amounts starting with “about” are a guess.', card.steps_guessed && 'The steps weren’t given, so they’re a suggestion.', !steps.length && !ingredients.length && 'Only the name came through. Add the rest whenever you like.'].filter(Boolean).join(' '))
  }
  const keepPicture = async p => { if (!p) return null; setDoing('Saving the picture…'); try { return (await uploadPicture(userId, toFile(p), 'recipes', 1200, 'meal-images')).url } catch { return null } }
  const read = () => run(async () => {
    const t = text.trim(), link = t.split(/\s+/).find(isLink), rest = link ? t.replace(link, '').trim() : t
    try {
      if (!link && t.length < 70 && !t.includes('\n')) { fill({ name: t }); return }
      let page = {}
      if (link) { setDoing('Opening the link…'); page = await readRecipeLink(link); if (page.error && !rest) throw new Error(page.error) }
      const only = link && !page.ingredients && !page.text && !page.name // TikTok shares the video, but not its caption
      if (only && !rest) throw new Error('TikTok won’t share what’s written under a video. Paste the caption in here after the link, or just add a name.')
      const more = { source_url: page.source_url || (link ? (/^https?:/.test(link) ? link : `https://${link}`) : null) }
      if (only && rest.length < 70) { fill({ name: rest }, more); return }
      let card = page
      if (!page.ingredients) { setDoing('Reading the recipe…'); card = await readRecipe({ text: [page.name, page.text, rest].filter(Boolean).join('\n').slice(0, 9000) }) }
      if (!card.name && !page.name) throw new Error('There wasn’t a recipe in that. Try a screenshot of it, or type the name.')
      more.image_url = await keepPicture(page.picture)
      fill({ ...card, name: card.name || page.name }, more)
    } finally { setDoing('') }
  })
  const readShot = file => run(async () => {
    try { setDoing('Reading your picture…'); const card = await readRecipe({ image: await shrink(file) }); if (!card.name) throw new Error('There wasn’t a recipe in that picture. Try a clearer one, or type the name.'); fill(card) } finally { setDoing('') }
  })
  const addPhoto = file => run(async () => { try { setDoing('Adding your photo…'); set({ image_url: (await uploadPicture(userId, file, 'recipes', 1200, 'meal-images')).url }); setChoices(null) } finally { setDoing('') } })
  const save = e => { e.preventDefault(); run(async () => onSaved(await saveMeal({
    name: form.name.trim(), meals: form.meals, effort: form.effort || 2, minutes: num(form.minutes), serves: num(form.serves), keeps_days: Number(form.keeps_days), ingredients: lines(form.ingredients), extras: lines(form.extras), steps: lines(form.steps), source_url: form.source_url || null, image_url: form.image_url || null, nutrition: figures(form.nutrition),
  }, meal?.id))) }
  const digits = key => e => set({ [key]: e.target.value.replace(/\D/g, '').slice(0, 3) })

  return (
    <Side title={meal ? 'Edit recipe' : 'Add a recipe'} onClose={onClose}>
      {!form ? (
        <form className="fd-add" onSubmit={e => { e.preventDefault(); if (text.trim()) read() }}>
          <label htmlFor="fd-paste">Paste a link or a caption, or just type a name</label>
          <textarea id="fd-paste" autoFocus rows={3} maxLength={9000} value={text} onChange={e => setText(e.target.value)} placeholder="tiktok.com/…  or  Boiled eggs and avocado" onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (text.trim()) read() } }} />
          <div><button className="btn btn-career" disabled={busy || !text.trim()}>{doing || 'Next'}</button><button type="button" className="btn fd-more" disabled={busy} onClick={() => shot.current.click()}>Use a screenshot or photo</button></div>
          <input ref={shot} type="file" accept="image/*" hidden onChange={e => { if (e.target.files[0]) readShot(e.target.files[0]); e.target.value = '' }} />
          {note}
          <p className="wk-quiet">You’ll see the card before it’s saved.</p>
        </form>
      ) : (
        <form className="fd-form" onSubmit={save}>
          {tell && <p className="fd-tell">{tell}</p>}
          <div className="fd-photo">{form.image_url ? <span className="fd-pic"><img src={form.image_url} alt="" /></span> : <span className="fd-pic none"><ImagePlus size={30} aria-hidden="true" /></span>}</div>
          <p className="fd-photo-links"><button type="button" className="wk-link" disabled={busy} onClick={() => photo.current.click()}>{form.image_url ? 'Change photo' : 'Add your photo'}</button><button type="button" className="wk-link" disabled={busy} aria-expanded={choices === 'link'} onClick={() => setChoices(c => (c === 'link' ? null : 'link'))}>Paste a picture link</button><button type="button" className="wk-link" disabled={busy || !form.name.trim()} aria-expanded={choices === 'find'} onClick={() => setChoices(c => (c === 'find' ? null : 'find'))}>Find a picture for me</button>{form.image_url && <button type="button" className="wk-link" onClick={() => set({ image_url: null })}>Remove</button>}{doing && <span>{doing}</span>}</p>
          <input ref={photo} type="file" accept="image/*" hidden onChange={e => { if (e.target.files[0]) addPhoto(e.target.files[0]); e.target.value = '' }} />
          {choices === 'link' && <PictureLink busy={busy} onPick={addPhoto} />}
          {choices === 'find' && <PickPicture name={form.name} busy={busy} onPick={addPhoto} />}
          <label>Name<input required maxLength={120} value={form.name} onChange={e => set({ name: e.target.value })} /></label>
          <div><p>When you’d eat it</p><Chips label="When you’d eat it" options={[...SLOTS, 'side'].map(s => [s, cap(s)])} on={form.meals} pick={s => set({ meals: form.meals.includes(s) ? form.meals.filter(x => x !== s) : [...form.meals, s] })} /></div>
          <div><p>Effort</p><Chips label="Effort" options={Object.entries(EFFORT).map(([n, name]) => [Number(n), name])} on={form.effort} pick={effort => set({ effort })} /></div>
          <div className="fd-nums"><label>Minutes<input inputMode="numeric" value={form.minutes} onChange={digits('minutes')} /></label><label>Serves<input inputMode="numeric" value={form.serves} onChange={digits('serves')} /></label><label>Leftovers keep<select value={form.keeps_days} onChange={e => set({ keeps_days: e.target.value })}>{[0, 1, 2, 3, 4].map(n => <option key={n} value={n}>{n ? `${n} day${n > 1 ? 's' : ''}` : 'Don’t keep'}</option>)}</select></label></div>
          <label>Ingredients, one on each line<textarea rows={7} placeholder={'2 eggs\n200g tomato sauce'} value={form.ingredients} onChange={e => set({ ingredients: e.target.value })} /></label>
          <label>Sometimes<textarea rows={2} placeholder="Extras you only add now and then" value={form.extras} onChange={e => set({ extras: e.target.value })} /></label>
          <label>Steps, one on each line<textarea rows={6} value={form.steps} onChange={e => set({ steps: e.target.value })} /></label>
          <details className="fd-more-form" open={Object.keys(form.nutrition).length > 0}><summary>Calories and protein, if you know them</summary><p className="wk-quiet">For one portion.</p><div className="fd-nums">{FIGURES.map(([k, name]) => <label key={k}>{name}<input inputMode="numeric" value={form.nutrition[k] ?? ''} onChange={e => set({ nutrition: { ...form.nutrition, [k]: e.target.value.replace(/\D/g, '').slice(0, 4) } })} /></label>)}</div></details>
          {note}
          <footer><button className="btn btn-career" disabled={busy || !form.name.trim()}>Save recipe</button><button type="button" className="wk-link" onClick={onClose}>Cancel</button>{!form.meals.length && <span className="wk-quiet">Pick when you’d eat it, or it won’t be suggested.</span>}</footer>
        </form>
      )}
    </Side>
  )
}
