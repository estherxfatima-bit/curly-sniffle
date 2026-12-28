import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { Heart, Minus, Plus } from 'lucide-react'
import { EFFORT, cap, leftoversOf, tiktokId, timeText } from '../../lib/food'
import { useSave } from '../../hooks/useSave'
import { Side } from '../money/bits'
import { Chips, Effort, Pic } from './bits'

// A recipe card, and, when it's open from the week, what to do with it there.
export default function Recipe({ meal, row, rows, data, me, food, onEdit, onSwap, onRemove, onRow, onCopy, onClose }) {
  const { busy, note, run } = useSave(), [sure, setSure] = useState(false), [playing, setPlaying] = useState(false), mine = meal.user_id === me, taste = data.tastes[meal.id] || {}, extras = row?.extras || []
  const later = row ? leftoversOf(row, rows) : [], cook = row?.kind === 'meal'
  const site = meal.source_url && (/tiktok\.com/.test(meal.source_url) ? 'Watch the TikTok' : 'Open the original')
  const clip = tiktokId(meal.source_url)
  return (
    <Side title={row ? `${format(parseISO(row.day), 'EEEE')} ${row.slot}` : 'Recipe'} onClose={onClose}>
      <div className="fd-recipe">
        {playing ? <div className="fd-video"><iframe title={`TikTok: ${meal.name}`} src={`https://www.tiktok.com/player/v1/${clip}?description=0&music_info=0&rel=0`} allow="fullscreen; encrypted-media" allowFullScreen /><p><button type="button" className="wk-link" onClick={() => setPlaying(false)}>Close the video</button><a href={meal.source_url} target="_blank" rel="noreferrer">Open in TikTok</a></p></div>
          : <div className="fd-photo"><Pic meal={meal} size={64} />{clip ? <button type="button" onClick={() => setPlaying(true)}>{site}</button> : site && <a href={meal.source_url} target="_blank" rel="noreferrer">{site}</a>}</div>}
        <div className="fd-title"><h2>{row?.kind === 'leftovers' ? 'Leftover ' : ''}{meal.name}</h2><button type="button" aria-pressed={!!taste.favourite} aria-label="Favourite" disabled={busy} onClick={() => run(() => food.taste(meal.id, { favourite: !taste.favourite }))}><Heart size={22} fill={taste.favourite ? 'currentColor' : 'none'} /></button></div>
        <p className="wk-quiet">{[(meal.meals || []).map((m, i) => (i ? m : cap(m))).join(', '), timeText(meal.minutes), meal.serves && `serves ${meal.serves}`, !mine && `${data.names[meal.user_id] || 'Your partner'}’s recipe`].filter(Boolean).join(' · ')}</p>
        {mine ? <Chips label="Effort" options={Object.entries(EFFORT).map(([n, name]) => [Number(n), name])} on={meal.effort} pick={effort => run(() => food.saveMeal({ effort }, meal.id))} /> : <Effort level={meal.effort} />}
        {note}
        {row && <section className="fd-row">
          {cook && <p><span>Eating</span><span className="fd-step"><button type="button" aria-label="One fewer" disabled={busy || row.people < 2} onClick={() => run(() => onRow(row, { people: row.people - 1 }))}><Minus size={16} /></button><b>{row.people}</b><button type="button" aria-label="One more" disabled={busy || row.people > 11} onClick={() => run(() => onRow(row, { people: row.people + 1 }))}><Plus size={16} /></button></span></p>}
          {cook && later.length > 0 && <p className="wk-quiet">Leftovers on {later.map(r => format(parseISO(r.day), 'EEEE')).join(' and ')}.</p>}
          <div><button type="button" className="btn btn-career" onClick={onSwap}>Swap it</button><button type="button" className="wk-link" disabled={busy} onClick={() => run(async () => { await onRemove(row); onClose() })}>Take it out{later.length ? ', with its leftovers' : ''}</button></div>
        </section>}
        {(meal.ingredients || []).length > 0 ? <><h3>Ingredients</h3><ul>{meal.ingredients.map((x, i) => <li key={i}>{x}</li>)}</ul></> : <p className="wk-quiet">No ingredients yet, so it won’t add anything to your shopping list.</p>}
        {(meal.extras || []).length > 0 && <><h3>Sometimes</h3>{cook ? <div className="fd-extras">{meal.extras.map(x => <label className="mo-check" key={x}><input type="checkbox" disabled={busy} checked={extras.includes(x)} onChange={() => run(() => onRow(row, { extras: extras.includes(x) ? extras.filter(y => y !== x) : [...extras, x] }))} />{x}</label>)}</div> : <ul>{meal.extras.map(x => <li key={x}>{x}</li>)}</ul>}</>}
        {(meal.steps || []).length > 0 && <><h3>Steps</h3><ol>{meal.steps.map((x, i) => <li key={i}>{x}</li>)}</ol></>}
        <footer>
          {mine ? <button type="button" className="btn fd-more" onClick={onEdit}>Edit</button> : <button type="button" className="btn fd-more" disabled={busy} onClick={() => run(onCopy)}>Save my own copy</button>}
          {taste.never ? <button type="button" className="wk-link" disabled={busy} onClick={() => run(() => food.taste(meal.id, { never: false }))}>Suggest it again</button> : <button type="button" className="wk-link" disabled={busy} onClick={() => run(() => food.taste(meal.id, { never: true }))}>Don’t suggest it</button>}
          {mine && (sure ? <button type="button" className="wk-link mo-danger" disabled={busy} onClick={() => run(async () => { await food.removeMeal(meal.id); onClose() })}>Yes, delete it for good</button> : <button type="button" className="wk-link" onClick={() => setSure(true)}>Delete</button>)}
        </footer>
      </div>
    </Side>
  )
}
