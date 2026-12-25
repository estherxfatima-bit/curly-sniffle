import { useState } from 'react'
import { addDays } from 'date-fns'
import { supabase } from '../../lib/supabase'
import { sendNudge } from '../../lib/alerts'
import { iso, mondayOf } from '../../lib/partners'
import { HabitPicture } from '../shared/Drawn'

const week = () => Array.from({ length: 7 }, (_, i) => iso(addDays(mondayOf(new Date()), i)))

// One thing you're both doing. Each person's own habit fills it in, so there's
// nothing extra to log.
export default function Challenge({ mine, theirs, name, challenge, onChanged }) {
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const me = mine.id, asked = challenge && !challenge.joined && challenge.partner_id === me
  const habit = c => (c.created_by === me ? [c.creator_habit, c.partner_habit] : [c.partner_habit, c.creator_habit])
  async function save(work) {
    setBusy(true); setProblem('')
    try { await work(); setForm(null); await onChanged() } catch { setProblem("That didn't save. Check your connection and try again.") }
    setBusy(false)
  }
  const must = ({ data, error }) => { if (error) throw error; return data }
  // Uses the habit you picked, or makes one with that name.
  const habitFor = async f => f.habit !== 'new' ? f.habit : must(await supabase.from('habits').insert({ user_id: me, name: f.title.trim(), emoji: f.emoji || '🎯', frequency_type: 'times_per_week', frequency_count: Number(f.times) }).select().single()).id
  const start = e => { e.preventDefault(); save(async () => {
    const title = form.habit === 'new' ? form.title.trim() : mine.habits.find(h => h.id === form.habit).name
    must(await supabase.from('partner_challenges').insert({ created_by: me, partner_id: theirs.id, title, per_week: Number(form.times), creator_habit: await habitFor(form) }).select().single())
    await sendNudge({ from: me, to: theirs.id, message: `Do this with me? ${title}, ${form.times} ${form.times === '1' ? 'time' : 'times'} a week`, about: 'doing something together', link: `/partners/${me}?find=together`, plain: true })
  }) }
  const join = e => { e.preventDefault(); save(async () => must(await supabase.from('partner_challenges').update({ joined: true, partner_habit: await habitFor({ ...form, title: challenge.title, times: challenge.per_week, emoji: theirs.habits.find(h => h.id === challenge.creator_habit)?.emoji }) }).eq('id', challenge.id).select().single())) }
  const end = () => save(async () => must(await supabase.from('partner_challenges').update({ ended_at: new Date().toISOString() }).eq('id', challenge.id).select().single()))
  const pick = <label>Your habit<select value={form?.habit} onChange={e => setForm({ ...form, habit: e.target.value })}>{mine.habits.map(h => <option key={h.id} value={h.id}>{h.name}</option>)}<option value="new">Make a new one</option></select></label>
  const first = mine.habits[0]?.id || 'new'
  const row = (person, label, id) => {
    const h = person.habits.find(x => x.id === id), done = new Set(person.logs.filter(l => l.habit_id === id).map(l => l.log_date)), n = week().filter(d => done.has(d)).length
    return (
      <div className="pt-days"><b>{label}</b>{week().map(d => <i key={d} role="img" aria-label={done.has(d) ? 'Done' : 'Not done'}>{done.has(d) && (h?.emoji ? <HabitPicture emoji={h.emoji} size={26} /> : '✓')}</i>)}<em>{n >= challenge.per_week ? 'Done' : `${n} of ${challenge.per_week}`}</em></div>
    )
  }
  return (
    <section className="card" data-find="together">
      <header className="pt-title"><h2>{challenge?.joined ? `Doing together: ${challenge.title}, ${challenge.per_week} a week` : 'Do something together'}</h2>{challenge && !asked && <button className="pt-link" disabled={busy} onClick={end}>{challenge.joined ? 'Finish it' : 'Take it back'}</button>}</header>
      {problem && <p role="alert" className="look-problem">{problem}</p>}
      {!challenge && !form && <><p className="pt-quiet">Pick one habit you both do a few times a week. It fills in as you each tick it.</p><button className="btn btn-ghost" onClick={() => setForm({ habit: first, title: '', times: '3' })}>Choose one</button></>}
      {!challenge && form && (
        <form className="pt-form" onSubmit={start}>
          <div>{pick}<label>Times a week<select value={form.times} onChange={e => setForm({ ...form, times: e.target.value })}>{[1, 2, 3, 4, 5, 6, 7].map(n => <option key={n}>{n}</option>)}</select></label></div>
          {form.habit === 'new' && <input autoFocus aria-label="What you'll do together" maxLength={80} placeholder="What you'll do together" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} />}
          <div><button className="btn btn-career" disabled={busy || (form.habit === 'new' && !form.title.trim())}>Ask {name}</button><button type="button" className="btn btn-ghost" onClick={() => setForm(null)}>Cancel</button></div>
        </form>
      )}
      {challenge && !challenge.joined && !asked && <p className="pt-quiet">{challenge.title}, {challenge.per_week} a week. Waiting for {name}.</p>}
      {asked && <><p>{name} wants to do this with you: <b>{challenge.title}, {challenge.per_week} a week</b></p>
        {form ? <form className="pt-form" onSubmit={join}><div>{pick}</div><div><button className="btn btn-career" disabled={busy}>Join</button><button type="button" className="btn btn-ghost" onClick={() => setForm(null)}>Cancel</button></div></form>
          : <div className="pt-answer"><button className="btn btn-career" onClick={() => setForm({ habit: mine.habits.find(h => h.name.toLowerCase() === challenge.title.toLowerCase())?.id || 'new' })}>I'm in</button><button className="btn btn-ghost" disabled={busy} onClick={end}>Not this one</button></div>}</>}
      {challenge?.joined && <><div className="pt-days head" aria-hidden="true"><b />{['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i}>{d}</span>)}<em /></div>{row(mine, 'You', habit(challenge)[0])}{row(theirs, name, habit(challenge)[1])}</>}
    </section>
  )
}
