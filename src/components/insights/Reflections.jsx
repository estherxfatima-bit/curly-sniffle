import { useEffect, useState } from 'react'
import { endOfMonth, format, parseISO } from 'date-fns'
import { supabase } from '../../lib/supabase'
import { useSave } from '../../hooks/useSave'
import { firstOf, monthName } from '../../lib/insights'
import { MOOD_NAMES } from '../../lib/drawn'
import { MoodPicture } from '../shared/Drawn'

const SYSTEM = 'You are a thoughtful journaling coach analysing someone\'s personal daily reflections. Be warm, insightful, and specific — reference what they actually wrote. Identify real patterns, not generic advice. Format with bold headers for each section.'
const filled = e => e.reflection_text || e.day_rating || e.tomorrow_priorities?.length

async function ask(entries) {
  const snapshot = entries.slice(0, 31).map(e => [`Date: ${e.date}`, e.day_rating && `Rating: ${e.day_rating}/5 (${MOOD_NAMES[e.day_rating]})`, e.reflection_text && `Reflection: ${e.reflection_text}`, e.tomorrow_priorities?.length && `Tomorrow's goals: ${e.tomorrow_priorities.join(', ')}`].filter(Boolean).join('\n')).join('\n\n---\n\n')
  const prompt = `Here are my daily reflection journal entries for one month:\n\n${snapshot}\n\nPlease analyse these and identify:\n1. **Mood patterns** — when do I tend to feel better or worse? Any recurring cycles?\n2. **Energy themes** — what drains vs energises me based on what I write?\n3. **Focus patterns** — what do I keep prioritising tomorrow vs actually doing?\n4. **Recurring challenges** — anything I mention repeatedly that might need addressing?\n5. **What's working** — positive patterns or wins I should keep doing\n\nBe specific and reference actual things I wrote. Keep it honest but constructive. 300-400 words. If there are too few entries to see a real pattern, say so plainly.`
  const { data: { session } } = await supabase.auth.getSession()
  const res = await fetch('/api/claude', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` }, body: JSON.stringify({ max_tokens: 800, system: SYSTEM, messages: [{ role: 'user', content: prompt }], skip_user_context: true }) })
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'That didn’t work. Try again.')
  return (await res.json()).content?.[0]?.text || ''
}
const Line = ({ text }) => <p>{text.split(/\*\*(.+?)\*\*/g).map((bit, i) => (i % 2 ? <b key={i}>{bit}</b> : bit))}</p>

// What you wrote in the evenings, a month at a time.
export default function Reflections({ userId, month }) {
  const [held, setHeld] = useState({}), [said, setSaid] = useState({}), { busy, note, run } = useSave(), [tries, setTries] = useState(0)
  useEffect(() => {
    let live = true
    supabase.from('daily_reflections').select('date, reflection_text, tomorrow_priorities, day_rating').eq('user_id', userId).gte('date', `${month}-01`).lte('date', format(endOfMonth(firstOf(month)), 'yyyy-MM-dd')).order('date', { ascending: false })
      .then(({ data, error }) => { if (live) setHeld({ month, list: error ? null : data.filter(filled) }) })
    return () => { live = false }
  }, [userId, month, tries])

  if (held.month !== month) return <p className="wk-empty">Loading…</p>
  if (!held.list) return <p className="wk-empty">Your reflections didn’t load. <button type="button" className="wk-link" onClick={() => setTries(n => n + 1)}>Try again</button></p>
  const list = held.list, wrote = list.filter(e => e.reflection_text).length, rated = [...list].reverse().filter(e => e.day_rating), name = monthName(month)
  if (!list.length) return <div className="in-card in-none"><h2>Nothing written in {name}</h2><p>Your evening reflections show up here. You can turn the evening nudge on in Settings.</p></div>
  return (
    <div className="in-grid">
      <article className="in-card">
        <header><p><b>{list.length}</b> {list.length === 1 ? 'reflection' : 'reflections'}</p></header>
        {rated.length > 0 && <><h2>How you rated each day</h2><ul className="in-days">{rated.map(e => <li key={e.date}><MoodPicture score={e.day_rating} width={34} /><small>{format(parseISO(e.date), 'd')}</small></li>)}</ul></>}
      </article>
      <article className="in-card">
        <h2>Look for patterns</h2>
        {said[month] ? <div className="in-said">{said[month].split('\n').filter(l => l.trim()).map((l, i) => <Line key={i} text={l} />)}</div> : <p className="wk-quiet">Claude reads {wrote === 1 ? 'the one you wrote' : `the ${wrote || list.length} from ${name}`} and tells you what keeps coming up. It uses a little of your Claude credit.{list.length < 5 && ' With so few, it may not find much.'}</p>}
        {note}
        <button type="button" className="btn btn-career in-go" disabled={busy} onClick={() => run(async () => { const text = await ask(list); setSaid(s => ({ ...s, [month]: text })) })}>{busy ? 'Reading…' : said[month] ? 'Look again' : `Look at ${format(firstOf(month), 'MMMM')}`}</button>
      </article>
      <div className="in-entries">{list.map(e => (
        <details key={e.date} className="in-card">
          <summary>{e.day_rating ? <MoodPicture score={e.day_rating} width={34} /> : <i />}<span><b>{format(parseISO(e.date), 'EEEE d MMMM')}</b><small>{e.reflection_text || (e.tomorrow_priorities?.length ? 'Plans for the next day' : MOOD_NAMES[e.day_rating])}</small></span></summary>
          {e.reflection_text && <p className="in-text">{e.reflection_text}</p>}
          {e.tomorrow_priorities?.length > 0 && <div><h3>For the next day</h3><ul>{e.tomorrow_priorities.map((p, i) => <li key={i}>{p}</li>)}</ul></div>}
        </details>))}</div>
    </div>
  )
}
