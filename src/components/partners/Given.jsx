import { useState } from 'react'
import { addDays, format, parseISO } from 'date-fns'
import { PRIORITY_LABELS, PRIORITY_LEVELS } from '../../lib/constants'
import { supabase } from '../../lib/supabase'
import { acceptGiven, declineGiven, giveTask, isDone, iso, mondayOf } from '../../lib/partners'
import WhenPicker from '../shared/WhenPicker'
import { Line } from './bits'

const Choice = ({ on, onClick, children }) => <button type="button" className="pt-pill" aria-pressed={on} onClick={onClick}>{children}</button>
const RECENT = 7 * 24 * 60 * 60 * 1000
const recent = a => Date.now() - new Date(a.done_at || a.created_at) < RECENT

// Tasks the two of you have given each other. They don't need to be about business.
export default function Given({ me, partner, name, given, tell, onChanged }) {
  const [form, setForm] = useState(null)
  const [saying, setSaying] = useState(null) // { id, why }
  const [saidYes, setSaidYes] = useState(null) // the one you're choosing a time for
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const today = iso(new Date()), sunday = iso(addDays(mondayOf(new Date()), 6))
  async function save(work) {
    setBusy(true); setProblem('')
    try { const error = await work(); if (error) throw error; setSaying(null); setSaidYes(null); await onChanged() } catch { setProblem("That didn't save. Check your connection and try again.") }
    setBusy(false)
  }
  const give = e => {
    e.preventDefault()
    const text = form.text.trim()
    if (!text) return
    save(async () => {
      const due = form.when === 'today' ? today : form.when === 'week' ? sunday : form.day
      const row = await giveTask({ me, partner, text, both: form.both, due, priority: form.priority, week: form.when === 'week' })
      tell(myName => ({ type: 'task_assigned', title: form.both ? `${myName} wants to do this with you` : `${myName} gave you a task`, body: text, link: '/?find=requests', source_id: `task_assigned:${row.id}` }))
      setForm(null)
    })
  }
  const answer = (a, when, why) => save(async () => {
    const error = when ? await acceptGiven(a, me, when) : await declineGiven(a, why)
    if (!error) {
      tell(myName => ({ type: 'task_assigned', title: when ? `${myName} accepted your task` : `${myName} can't take this one`, body: why ? `${a.text}: ${why}` : a.text, link: `/partners/${me}?find=${a.id}`, source_id: `answer:${a.id}:${crypto.randomUUID()}` }))
    }
    return error
  })
  const tick = a => save(async () => {
    const side = a.from_user_id === me ? 'complete_from' : 'complete_to'
    return (await supabase.from('partner_assignments').update({ [side]: !a[side] }).eq('id', a.id)).error
  })
  const planned = (a, own) => {
    if (!a.planned_for) return ''
    const thisWeek = iso(mondayOf(new Date()))
    const at = a.planned_in === 'week' ? (a.planned_for <= thisWeek ? "this week's list" : "next week's list") : a.planned_for <= today ? "today's list" : format(parseISO(a.planned_for), 'EEE d MMM')
    return own ? `on ${at}` : a.planned_in === 'week' || a.planned_for <= today ? `has it on ${at}` : `will do it on ${at}`
  }
  const says = a => {
    const mine = a.from_user_id === me, due = a.due_date && !isDone(a) ? `by ${a.due_date === today ? 'today' : format(parseISO(a.due_date), 'EEE d MMM')}` : ''
    const who = a.status === 'declined' ? (mine ? `${name} can't do this${a.decline_reason ? `: ${a.decline_reason}` : ''}` : 'You said no')
      : a.status === 'pending' ? (mine ? `Waiting for ${name}` : `From ${name}`)
      : isDone(a) ? (a.is_joint ? 'You both did it' : mine ? `${name} did it` : 'You did it')
      : a.is_joint ? ((mine ? a.complete_from : a.complete_to) ? `Your part is done, waiting for ${name}` : (mine ? a.complete_to : a.complete_from) ? `${name}'s part is done` : 'Both of you')
      : mine ? `${name} ${planned(a) || 'is doing it'}` : `From ${name}${a.planned_for ? `, ${planned(a, true)}` : ''}`
    return [who, due, a.priority_level && !isDone(a) && a.status !== 'declined' && `${PRIORITY_LABELS[a.priority_level].toLowerCase()} priority`].filter(Boolean).join(', ')
  }
  const list = given.filter(a => (isDone(a) || a.status === 'declined' ? recent(a) : true)).sort((a, b) => isDone(a) - isDone(b))
  return (
    <section className="card">
      <header className="pt-title"><h2>Tasks for each other</h2>{!form && <button className="btn btn-career" onClick={() => setForm({ text: '', both: false, when: 'week', day: '', priority: '' })}>Give a task</button>}</header>
      {form && (
        <form className="pt-form" onSubmit={give}>
          <input autoFocus aria-label="The task" maxLength={200} value={form.text} onChange={e => setForm({ ...form, text: e.target.value })} placeholder="What needs doing" />
          <div role="group" aria-label="Who"><span>Who</span><Choice on={!form.both} onClick={() => setForm({ ...form, both: false })}>{name}</Choice><Choice on={form.both} onClick={() => setForm({ ...form, both: true })}>Both of us</Choice></div>
          <div role="group" aria-label="When"><span>When</span>{[['today', 'Today'], ['week', 'This week'], ['day', 'Pick a day'], ['', 'Any time']].map(([k, l]) => <Choice key={k} on={form.when === k} onClick={() => setForm({ ...form, when: k })}>{l}</Choice>)}{form.when === 'day' && <input type="date" aria-label="Day" min={today} value={form.day} onChange={e => setForm({ ...form, day: e.target.value })} />}</div>
          <div role="group" aria-label="Priority"><span>Priority</span>{['', ...PRIORITY_LEVELS].map(p => <Choice key={p} on={form.priority === p} onClick={() => setForm({ ...form, priority: p })}>{PRIORITY_LABELS[p] || 'None'}</Choice>)}</div>
          <div><button className="btn btn-career" disabled={busy || !form.text.trim()}>Send to {name}</button><button type="button" className="btn btn-ghost" onClick={() => setForm(null)}>Cancel</button></div>
        </form>
      )}
      {problem && <p role="alert" className="look-problem">{problem}</p>}
      {!list.length && !form && <p className="pt-quiet">Give {name} something to do, or pick something to do together. It doesn't need to be about business.</p>}
      {list.map(a => {
        const mine = a.from_user_id === me, asked = a.status === 'pending' && !mine, can = a.status !== 'declined' && (mine ? a.is_joint : a.status !== 'pending')
        return (
          <div key={a.id}>
            <Line id={a.id} done={isDone(a) || (can && (mine ? a.complete_from : a.complete_to))} onTick={can ? () => tick(a) : null} note={says(a)}
              nudge={mine && a.status !== 'declined' && !a.complete_to ? { to: partner, name, about: a.text, link: a.status === 'pending' ? '/?find=requests' : `/partners/${me}?find=${a.id}` } : null}>{a.text}</Line>
            {asked && (saying?.id === a.id
              ? <form className="pt-answer" onSubmit={e => { e.preventDefault(); answer(a, null, saying.why.trim()) }}><input autoFocus aria-label="Why not" placeholder="Why not? (optional)" maxLength={200} value={saying.why} onChange={e => setSaying({ id: a.id, why: e.target.value })} /><button className="btn btn-career" disabled={busy}>Send</button><button type="button" className="btn btn-ghost" onClick={() => setSaying(null)}>Cancel</button></form>
              : saidYes === a.id ? <WhenPicker busy={busy} onPick={when => answer(a, when)} onCancel={() => setSaidYes(null)} />
              : <div className="pt-answer"><button className="btn btn-career" disabled={busy} onClick={() => setSaidYes(a.id)}>Accept</button><button className="btn btn-ghost" disabled={busy} onClick={() => setSaying({ id: a.id, why: '' })}>I can't</button></div>)}
          </div>
        )
      })}
    </section>
  )
}
