import { useState } from 'react'
import { readRecipeLink } from '../../lib/claude'
import { toFile, uploadPicture } from '../../lib/pictures'
import { SLOTS, cap, timeText } from '../../lib/food'
import { Chips, Effort, Pic } from './bits'

// Cards that came from a link but have no picture can get theirs from it, all at once.
function Pictures({ list, me, saveMeal }) {
  const [at, setAt] = useState(null), [says, setSays] = useState('')
  const go = async () => {
    let got = 0, missed = 0
    for (const [i, m] of list.entries()) {
      setAt(i + 1)
      try { const { picture } = await readRecipeLink(m.source_url); if (!picture) throw new Error(); await saveMeal({ image_url: (await uploadPicture(me, toFile(picture), 'recipes', 1200, 'meal-images')).url }, m.id); got++ } catch { missed++ }
      if (!got && missed === 3) break // the site isn't answering, so stop asking
    }
    setAt(null); setSays(!got ? 'Those links wouldn’t give us their pictures. You can add your own photo or a screenshot on each card.' : missed ? `Got ${got}. ${missed} wouldn’t come through, so add those yourself.` : '')
  }
  if (!list.length && !says) return null
  return <p className="fd-fetch">{says ? <span>{says}</span> : at ? <span role="status">Getting pictures, {at} so far…</span> : <><span>{list.length} recipe{list.length === 1 ? ' has' : 's have'} a link but no picture.</span><button type="button" className="wk-link" onClick={go}>Get {list.length === 1 ? 'it' : 'them'} from the links</button></>}</p>
}

export default function Recipes({ data, me, saveMeal, onOpen, onAdd }) {
  const [meal, setMeal] = useState('all'), [effort, setEffort] = useState(0), [q, setQ] = useState(''), { meals, tastes } = data
  const kinds = [['all', 'All'], ...[...SLOTS, 'side'].filter(s => meals.some(m => m.meals?.includes(s))).map(s => [s, cap(s)]), ...(Object.values(tastes).some(t => t.favourite) ? [['fav', 'Favourites']] : [])]
  const list = meals.filter(m => (meal === 'all' || (meal === 'fav' ? tastes[m.id]?.favourite : m.meals?.includes(meal))) && (!effort || m.effort === effort) && m.name.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => a.name.localeCompare(b.name))
  if (!meals.length) return <div className="fd-none"><h2>Start with what you already eat</h2><p>Paste a TikTok or recipe link, add a screenshot, or just type a name.</p><button type="button" className="btn btn-career" onClick={onAdd}>Add a recipe</button></div>
  return (
    <>
      <div className="fd-filter"><Chips label="Meal" options={kinds} on={meal} pick={setMeal} /><Chips label="Effort" options={[[1, 'Easy'], [2, 'Medium'], [3, 'Big cook']]} on={effort} pick={n => setEffort(effort === n ? 0 : n)} /><input type="search" aria-label="Search recipes" placeholder="Search" value={q} onChange={e => setQ(e.target.value)} /></div>
      <Pictures list={meals.filter(m => m.user_id === me && m.source_url && !m.image_url)} me={me} saveMeal={saveMeal} />
      <div className="fd-library">{list.map(m => <button type="button" key={m.id} onClick={() => onOpen(m)}><Pic meal={m} size={42} /><b>{m.name}</b><small>{[timeText(m.minutes), m.serves > 1 && `serves ${m.serves}`, m.user_id !== me && data.names[m.user_id]].filter(Boolean).join(', ') || 'Card not finished'}</small><Effort level={m.effort} /></button>)}</div>
      {!list.length && <p className="wk-empty">Nothing matches that.</p>}
    </>
  )
}
