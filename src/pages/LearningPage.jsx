import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { Lock, Plus, Star } from 'lucide-react'
import '../learning.css'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { STATES, doneOf, inOrder, stateOf, table, write } from '../lib/learning'
import TrackForm from '../components/learning/TrackForm'
import TrackPage from '../components/learning/TrackPage'

function TrackCard({ track, steps, onOpen }) {
  const done = doneOf(steps)
  const next = inOrder(steps).find(s => s.status !== 'Done')
  return (
    <button className="card learn-card" onClick={onOpen}>
      <h3>{track.name.trim()}{track.private && <Lock size={13} aria-label="Hidden from partners" />}</h3>
      {track.why_text && <p>{track.why_text}</p>}
      <span className="learn-next">{next ? <><small>Next</small>{next.title}</> : steps.length ? <><small>All done so far</small>Add the next thing</> : <><small>Empty</small>Add your first step</>}</span>
      <span className="learn-bar"><i style={{ width: `${steps.length ? done / steps.length * 100 : 0}%` }} /></span>
      <span className="learn-card-foot"><span>{steps.length ? `${done} of ${steps.length} done` : track.category}</span>{track.target_date && <span>by {format(parseISO(track.target_date), 'd MMM yyyy')}</span>}</span>
    </button>
  )
}

export default function LearningPage() {
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const [data, setData] = useState(null)
  const [adding, setAdding] = useState(false)
  const [problem, setProblem] = useState('')
  const openId = params.get('track')
  const userId = user?.id

  useEffect(() => {
    if (!userId || openId) return
    let live = true
    async function load() {
      const [tracks, goals, profile] = await Promise.all([
        write(table('tracks').select('*').eq('user_id', userId).order('created_at')),
        supabase.from('goals').select('id,primary_goal').eq('user_id', userId),
        supabase.from('profiles').select('ai_enabled').eq('id', userId).maybeSingle(),
      ])
      const steps = tracks.length ? await write(table('steps').select('id,track_id,status,is_weekly_focus,title,sort_order,created_at').in('track_id', tracks.map(t => t.id))) : []
      if (live) setData({ userId, tracks, steps, goals: goals.data || [], ai: !!profile.data?.ai_enabled })
    }
    load().catch(() => live && setProblem("Learning didn't load. Check your connection and refresh the page."))
    return () => { live = false }
  }, [userId, openId])

  // A track opened straight from its link still needs its own details.
  useEffect(() => {
    if (!userId || !openId || data?.userId === userId) return
    let live = true
    Promise.all([
      write(table('tracks').select('*').eq('user_id', userId).order('created_at')),
      supabase.from('goals').select('id,primary_goal').eq('user_id', userId),
      supabase.from('profiles').select('ai_enabled').eq('id', userId).maybeSingle(),
    ]).then(([tracks, goals, profile]) => live && setData({ userId, tracks, steps: [], goals: goals.data || [], ai: !!profile.data?.ai_enabled }))
      .catch(() => live && setProblem("Learning didn't load. Check your connection and refresh the page."))
    return () => { live = false }
  }, [userId, openId, data?.userId])

  const show = (track, step) => { setParams(step ? { track, step } : { track }); window.scrollTo?.(0, 0) }
  async function start(form) {
    const track = await write(table('tracks').insert({ user_id: userId, ...form }).select().single())
    setData(d => ({ ...d, tracks: [...d.tracks, track] })); setAdding(false); show(track.id)
  }
  async function tick(step) {
    const status = step.status === 'Done' ? 'In progress' : 'Done'
    const set = s => setData(d => ({ ...d, steps: d.steps.map(x => x.id === step.id ? { ...x, status: s } : x) }))
    set(status)
    try { await write(table('steps').update({ status }).eq('id', step.id)); setProblem('') } catch (e) { set(step.status); setProblem(e.message) }
  }

  if (!data) return <div className="learn">{problem ? <p className="look-problem" role="alert">{problem}</p> : <p>Loading…</p>}</div>

  const open = data.tracks.find(t => t.id === openId)
  if (open) return (
    <TrackPage key={open.id} track={open} goals={data.goals} aiEnabled={data.ai} userId={userId} openStep={params.get('step')} onBack={() => setParams({})}
      onChange={patch => setData(d => ({ ...d, tracks: d.tracks.map(t => t.id === open.id ? { ...t, ...patch } : t) }))}
      onDelete={async () => { await write(table('tracks').delete().eq('id', open.id)); setData(d => ({ ...d, tracks: d.tracks.filter(t => t.id !== open.id) })); setParams({}) }} />
  )

  const stepsOf = t => data.steps.filter(s => s.track_id === t.id)
  const week = data.steps.filter(s => s.is_weekly_focus)
  return (
    <div className="learn">
      <div className="page-header learn-top">
        <div><h1>Learning</h1><p>What you're learning, with your notes</p></div>
        {!adding && <button className="btn btn-learn" onClick={() => setAdding(true)}><Plus size={15} /> Learn something new</button>}
      </div>
      {problem && <p className="look-problem" role="alert">{problem}</p>}
      {openId && <p className="look-problem" role="alert">That one isn't here any more.</p>}
      {adding && <TrackForm goals={data.goals} onSave={start} onCancel={() => setAdding(false)} />}
      {week.length > 0 && (
        <section className="card learn-week"><h3><Star size={16} fill="currentColor" /> This week</h3>
          <ul>{week.map(s => <li key={s.id} className={s.status === 'Done' ? 'done' : ''}><button className="learn-tick" aria-pressed={s.status === 'Done'} aria-label={`Mark ${s.title} as ${s.status === 'Done' ? 'not done' : 'done'}`} onClick={() => tick(s)}>{s.status === 'Done' && '✓'}</button><button className="learn-name" onClick={() => show(s.track_id, s.id)}><b>{s.title}</b><small>{data.tracks.find(t => t.id === s.track_id)?.name.trim()}</small></button></li>)}</ul>
        </section>
      )}
      {!data.tracks.length && !adding && <p className="learn-none">Nothing here yet. Start with one thing you want to get better at.</p>}
      {STATES.map(state => {
        const group = data.tracks.filter(t => stateOf(t, stepsOf(t)) === state)
        return group.length > 0 && <section key={state} className="learn-group"><h2>{state}</h2><div className="learn-cards">{group.map(t => <TrackCard key={t.id} track={t} steps={stepsOf(t)} onOpen={() => show(t.id)} />)}</div></section>
      })}
    </div>
  )
}
