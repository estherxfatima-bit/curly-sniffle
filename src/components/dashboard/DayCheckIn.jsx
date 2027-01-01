import { useEffect, useRef, useState } from 'react'
import { format } from 'date-fns'
import '../../weekly.css'
import '../../energy.css'
import { supabase } from '../../lib/supabase'
import { MOODS } from '../../lib/wellness'
import { LEVELS, LEVEL_SAYS, daySays } from '../../lib/energy'
import { useEnergy } from '../../hooks/useEnergy'
import { useSave } from '../../hooks/useSave'
import { MoodPicture } from '../shared/Drawn'

// One small button: how you are today. Mood is only kept. Energy changes what
// the day shows. children: what sits beside the button.
export default function DayCheckIn({ userId, date, small, children }) {
  const today = format(new Date(), 'yyyy-MM-dd'), isToday = date === today, energy = useEnergy(), [held, setHeld] = useState({}), [open, setOpen] = useState(false), { busy, note, run } = useSave(), box = useRef(null)
  const ready = held.date === date && energy.ready, mood = ready ? held.mood : null, level = isToday ? energy.chosen : null
  useEffect(() => {
    let live = true
    supabase.from('mood_logs').select('mood_score').eq('user_id', userId).eq('log_date', date).maybeSingle().then(({ data }) => { if (live) setHeld({ date, mood: data?.mood_score || null }) })
    return () => { live = false }
  }, [userId, date])
  useEffect(() => {
    if (!open) return
    const away = e => { if (!box.current?.contains(e.target)) setOpen(false) }, esc = e => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('click', away); document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('click', away); document.removeEventListener('keydown', esc) }
  }, [open])
  const pickEnergy = async v => { if (await run(() => energy.set(v === level ? null : v)) && v !== level && mood) setOpen(false) }
  const pickMood = async v => {
    const ok = await run(async () => { const { error } = await supabase.from('mood_logs').upsert({ user_id: userId, mood_score: v, log_date: date }, { onConflict: 'user_id,log_date' }); if (error) throw new Error('That didn’t save. Check your connection and try again.') })
    if (ok) { setHeld({ date, mood: v }); if (!isToday || level) setOpen(false) }
  }
  const word = mood && MOODS[mood - 1][1].toLowerCase(), says = level ? `${LEVEL_SAYS[level]}${word ? `, ${word} mood` : ''}` : word ? `${word[0].toUpperCase()}${word.slice(1)} mood` : isToday ? 'How are you today?' : 'How was this day?'
  return (
    <div className="dc" ref={box}>
      <div className="dc-bar">{children}{ready && date <= today && <button type="button" className={`dc-pill ${level || mood ? '' : 'ask'}`} aria-expanded={open} onClick={() => setOpen(o => !o)}>{says}</button>}</div>
      {ready && (level === 'low' || level === 'up') && energy.plan && <p className="dc-says" role="status">{daySays(level, energy.plan, small)}<button type="button" disabled={busy} onClick={() => run(() => energy.set('normal'))}>Back to normal</button></p>}
      {open && ready && <div className="dc-open wk" role="group" aria-label="How you are">
        {isToday && <div className="dc-row"><b>Energy</b><span>{LEVELS.map(([id, name]) => <button type="button" key={id} className="dc-chip" aria-pressed={level === id} disabled={busy} onClick={() => pickEnergy(id)}>{name}</button>)}</span></div>}
        <div className="dc-row"><b>Mood</b><span>{MOODS.map(([n, name]) => <button type="button" key={n} className="dc-mood" aria-pressed={mood === n} aria-label={name} disabled={busy} onClick={() => pickMood(n)}><MoodPicture score={n} width={38} /><small>{name}</small></button>)}</span></div>
        {note}
        {isToday && !level && <p>Energy sorts your day to suit you, without moving anything. Mood is just for you to look back on.</p>}
      </div>}
    </div>
  )
}
