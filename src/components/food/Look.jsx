import { useState } from 'react'
import { Play } from 'lucide-react'
import { cap, tiktokId, timeText } from '../../lib/food'
import { Effort, Nutrition, Pic } from './bits'

// The picture, which plays the TikTok when you tap anywhere on it.
export function Clip({ meal }) {
  const [playing, setPlaying] = useState(false), clip = tiktokId(meal.source_url)
  if (playing) return <div className="fd-video"><iframe title={`TikTok: ${meal.name}`} src={`https://www.tiktok.com/player/v1/${clip}?description=0&music_info=0&rel=0`} allow="fullscreen; encrypted-media" allowFullScreen /><p><button type="button" className="wk-link" onClick={() => setPlaying(false)}>Close the video</button><a href={meal.source_url} target="_blank" rel="noreferrer">Open in TikTok</a></p></div>
  if (clip) return <button type="button" className="fd-photo fd-clip" onClick={() => setPlaying(true)}><Pic meal={meal} size={64} /><span><Play size={15} fill="currentColor" aria-hidden="true" />Watch the TikTok</span></button>
  return <div className="fd-photo"><Pic meal={meal} size={64} />{meal.source_url && <a href={meal.source_url} target="_blank" rel="noreferrer">{/tiktok\.com/.test(meal.source_url) ? 'Watch the TikTok' : 'Open the original'}</a>}</div>
}

// A quick look at a recipe while you're choosing, without losing your place.
export default function Look({ meal, onBack, children }) {
  return (
    <div className="fd-recipe fd-look">
      <button type="button" className="wk-link" onClick={onBack}>Back to the list</button>
      <Clip meal={meal} />
      <div className="fd-title"><h2>{meal.name}</h2></div>
      <p className="wk-quiet">{[(meal.meals || []).map((m, i) => (i ? m : cap(m))).join(', '), timeText(meal.minutes), meal.serves && `serves ${meal.serves}`].filter(Boolean).join(', ')}</p>
      <Effort level={meal.effort} />
      <Nutrition meal={meal} />
      {(meal.ingredients || []).length > 0 && <><h3>Ingredients</h3><ul>{meal.ingredients.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
      {(meal.steps || []).length > 0 && <><h3>Steps</h3><ol>{meal.steps.map((x, i) => <li key={i}>{x}</li>)}</ol></>}
      <footer>{children}</footer>
    </div>
  )
}
