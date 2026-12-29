import { useState } from 'react'
import { SLOTS, cap } from '../../lib/food'
import { GOOD_FOR, fits } from '../../lib/foodMatch'
import { Chips, Effort, Pic, Facts } from './bits'

export default function Recipes({ data, me, onOpen, onAdd, onPictures }) {
  const [meal, setMeal] = useState('all'), [effort, setEffort] = useState(0), [good, setGood] = useState([]), [q, setQ] = useState(''), { meals, tastes } = data, bare = meals.filter(m => m.user_id === me && !m.image_url)
  const kinds = [['all', 'All'], ...[...SLOTS, 'side'].filter(s => meals.some(m => m.meals?.includes(s))).map(s => [s, cap(s)]), ...(Object.values(tastes).some(t => t.favourite) ? [['fav', 'Favourites']] : [])]
  const list = meals.filter(m => (meal === 'all' || (meal === 'fav' ? tastes[m.id]?.favourite : m.meals?.includes(meal))) && (!effort || m.effort === effort) && fits(m, good) && m.name.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => a.name.localeCompare(b.name))
  if (!meals.length) return <div className="fd-none"><h2>Start with what you already eat</h2><p>Paste a TikTok or recipe link, add a screenshot, or just type a name.</p><button type="button" className="btn btn-career" onClick={onAdd}>Add a recipe</button></div>
  return (
    <>
      <div className="fd-filter"><Chips label="Meal" options={kinds} on={meal} pick={setMeal} /><Chips label="Effort" options={[[1, 'Easy'], [2, 'Medium'], [3, 'Big cook']]} on={effort} pick={n => setEffort(effort === n ? 0 : n)} /><Chips label="Good for" options={GOOD_FOR} on={good} pick={id => setGood(good.includes(id) ? good.filter(x => x !== id) : [...good, id])} /><input type="search" aria-label="Search recipes" placeholder="Search" value={q} onChange={e => setQ(e.target.value)} /></div>
      {good.length > 0 && <p className="wk-quiet fd-how">{list.length} {list.length === 1 ? 'recipe' : 'recipes'}. Where a recipe has no figures, this goes by its ingredients.</p>}
      {bare.length > 0 && <p className="fd-fetch"><span>{bare.length} recipe{bare.length === 1 ? ' has' : 's have'} no picture.</span><button type="button" className="wk-link" onClick={() => onPictures(bare)}>{bare.length === 1 ? 'Pick one' : 'Pick them now'}</button></p>}
      <div className="fd-library">{list.map(m => <button type="button" key={m.id} onClick={() => onOpen(m)}><Pic meal={m} size={42} /><b>{m.name}</b>{m.minutes || m.serves || m.ingredients?.length ? <Facts meal={m} more={[m.serves > 1 && `serves ${m.serves}`, m.user_id !== me && data.names[m.user_id]].filter(Boolean).join(', ')} /> : <small>Card not finished</small>}<Effort level={m.effort} /></button>)}</div>
      {!list.length && <p className="wk-empty">Nothing matches that.</p>}
    </>
  )
}
