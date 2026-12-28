import { Minus } from 'lucide-react'
import { MOODS, WATER } from '../../lib/wellness'
import { MoodPicture } from '../shared/Drawn'
import Ring from '../ui/Ring'

const HOURS = [[4, '<5'], [5, '5'], [6, '6'], [7, '7'], [8, '8'], [9, '9+']]
const litres = ml => `${(ml / 1000).toLocaleString('en-GB', { maximumFractionDigits: 2 })} l`

// Mood, sleep and water, in three taps.
export default function CheckIn({ mood, log, busy, onMood, onLog }) {
  const ml = log?.hydration_ml || 0, slept = log?.sleep_hours == null ? null : Math.min(9, Math.max(4, Math.floor(Number(log.sleep_hours))))
  return (
    <article className="mo-card we-check">
      <div><h2>How do you feel?</h2><div className="mood-row" role="group" aria-label="Mood">{MOODS.map(([n, name]) => <button key={n} type="button" disabled={busy} aria-pressed={mood === n} onClick={() => onMood(n)}><MoodPicture score={n} width="100%" /><span>{name}</span></button>)}</div></div>
      <div><h2>Hours slept</h2><div className="fd-chips" role="group" aria-label="Hours slept">{HOURS.map(([n, name]) => <button key={n} type="button" disabled={busy} aria-label={n === 4 ? 'Under 5' : name} aria-pressed={slept === n} onClick={() => onLog({ sleep_hours: slept === n ? null : n })}>{name}</button>)}</div></div>
      <div><h2>Water</h2><div className="we-water"><Ring pct={Math.round((ml / WATER) * 100)} size={78} /><p><b>{litres(ml)}</b><small>of {litres(WATER)}</small></p><span>{[250, 500].map(n => <button key={n} type="button" className="btn fd-more" disabled={busy} onClick={() => onLog({ hydration_ml: ml + n })}>+{n}ml</button>)}<button type="button" className="we-less" aria-label="Take 250ml off" disabled={busy || !ml} onClick={() => onLog({ hydration_ml: Math.max(0, ml - 250) })}><Minus size={16} /></button></span></div></div>
    </article>
  )
}
