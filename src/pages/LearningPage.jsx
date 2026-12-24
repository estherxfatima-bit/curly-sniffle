import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { ArrowLeft, Folder, Lock, Plus, Star, StickyNote } from 'lucide-react'
import '../learning.css'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { useStored } from '../hooks/useStored'
import { RESEARCH, STATES, doneOf, inOrder, stateOf, table, write } from '../lib/learning'
import { addSample } from '../lib/learningSample'
import Board from '../components/learning/Board'
import Research from '../components/learning/Research'
import TopicFolder from '../components/learning/TopicFolder'
import TrackForm from '../components/learning/TrackForm'
import TrackPage from '../components/learning/TrackPage'

const SIZE = { min: 90, max: 280, start: 160 }

function TopicDoor({ track, steps, cover, onOpen }) {
  const done = doneOf(steps)
  const next = inOrder(steps).find(s => s.status !== 'Done')
  return (
    <button className="learn-door" onClick={onOpen}>
      <TopicFolder id={track.id} cover={cover} />
      <b>{track.name.trim()}{track.private && <Lock size={12} aria-label="Hidden from partners" />}</b>
      <span>{steps.length ? `${done} of ${steps.length} done` : 'Nothing in it yet'}</span>
      {next && <span>Next: {next.title}</span>}
      {track.target_date && <span>By {format(parseISO(track.target_date), 'd MMM yyyy')}</span>}
    </button>
  )
}

export default function LearningPage() {
  const { user } = useAuth()
  const [params, setParams] = useSearchParams()
  const [data, setData] = useState(null)
  const [adding, setAdding] = useState(false)
  const [sampling, setSampling] = useState(false)
  const [problem, setProblem] = useState('')
  const [sizing, setSizing] = useState(null) // folder size while the slider moves
  const openId = params.get('track')
  const userId = user?.id
  const folders = useStored(userId, 'learning:folders')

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

  const kept = folders.value || []
  const coverOf = id => kept.find(k => k.id === id)?.cover
  const width = sizing || kept.find(k => k.id === 'folders')?.width || SIZE.start
  const keepFolder = async item => {
    if (folders.value === undefined) throw new Error("Your folders haven't loaded. Refresh the page and try again.")
    await folders.save([...kept.filter(k => k.id !== item.id), item])
  }
  const keepSize = () => { if (sizing) keepFolder({ id: 'folders', width: sizing }).catch(e => setProblem(e.message)).finally(() => setSizing(null)) }

  const show = (track, step) => { setParams(step ? { track, step } : { track }); window.scrollTo?.(0, 0) }
  async function start(form) {
    const track = await write(table('tracks').insert({ user_id: userId, ...form }).select().single())
    setData(d => ({ ...d, tracks: [...d.tracks, track] })); setAdding(false); show(track.id)
  }
  async function sample() {
    if (sampling) return
    setSampling(true)
    try { const track = await addSample(userId); setData(d => ({ ...d, tracks: [...d.tracks, track] })); setProblem(''); show(track.id) } catch (e) { setProblem(e.message) }
    setSampling(false)
  }
  async function tick(step) {
    const status = step.status === 'Done' ? 'In progress' : 'Done'
    const set = s => setData(d => ({ ...d, steps: d.steps.map(x => x.id === step.id ? { ...x, status: s } : x) }))
    set(status)
    try { await write(table('steps').update({ status }).eq('id', step.id)); setProblem('') } catch (e) { set(step.status); setProblem(e.message) }
  }

  if (!data) return <div className="learn">{problem ? <p className="look-problem" role="alert">{problem}</p> : <p>Loading…</p>}</div>

  if (params.get('board')) return (
    <div className="learn">
      <button className="learn-back" onClick={() => setParams({})}><ArrowLeft size={15} /> Learning</button>
      <header className="learn-head"><div><h1>Brain dump</h1><p>For anything that doesn't have a folder yet.</p></div></header>
      <Board userId={userId} id="learning" />
    </div>
  )

  const list = data.tracks.find(t => t.category === RESEARCH)
  const topics = data.tracks.filter(t => t.category !== RESEARCH)
  const open = topics.find(t => t.id === openId)
  if (open) return (
    <TrackPage key={open.id} track={open} topics={topics.map(t => ({ ...t, cover: coverOf(t.id) }))} onSwitch={id => show(id)} goals={data.goals} aiEnabled={data.ai} userId={userId} openStep={params.get('step')} view={params.get('view') === 'board' ? 'board' : 'steps'} onView={v => setParams(v === 'board' ? { track: open.id, view: v } : { track: open.id })}
      cover={coverOf(open.id)} onCover={cover => keepFolder({ id: open.id, cover })} onBack={() => setParams({})}
      onChange={patch => setData(d => ({ ...d, tracks: d.tracks.map(t => t.id === open.id ? { ...t, ...patch } : t) }))}
      onDelete={async () => { await write(table('tracks').delete().eq('id', open.id)); await supabase.from('dashboard_layout').delete().eq('user_id', userId).in('view', [`board:${open.id}`, `sections:${open.id}`]); setData(d => ({ ...d, tracks: d.tracks.filter(t => t.id !== open.id) })); setParams({}) }} />
  )

  const stepsOf = t => data.steps.filter(s => s.track_id === t.id)
  const week = data.steps.filter(s => s.is_weekly_focus && s.track_id !== list?.id)
  const groups = STATES.map(state => [state, topics.filter(t => stateOf(t, stepsOf(t)) === state)]).filter(([, l]) => l.length)
  return (
    <div className="learn">
      <div className="page-header learn-top">
        <div><h1>Learning</h1><p>What you're learning, with your notes</p></div>
        <div className="learn-top-buttons"><button className="btn btn-ghost" onClick={() => setParams({ board: '1' })}><StickyNote size={15} /> Brain dump</button>{!adding && <button className="btn btn-learn" onClick={() => setAdding(true)}><Plus size={15} /> New folder</button>}</div>
      </div>
      {problem && <p className="look-problem" role="alert">{problem}</p>}
      {openId && <p className="look-problem" role="alert">That one isn't here any more.</p>}
      {adding && <TrackForm goals={data.goals} onSave={start} onCancel={() => setAdding(false)} />}
      <div className="learn-home">
        <div>
          {topics.length > 0 && <label className="business-folder-size learn-size"><span className="sr-only">Folder size</span><Folder size={13} aria-hidden="true" /><input type="range" min={SIZE.min} max={SIZE.max} step="10" value={width} onChange={e => setSizing(Number(e.target.value))} onPointerUp={keepSize} onKeyUp={keepSize} onBlur={keepSize} /><Folder size={20} aria-hidden="true" /></label>}
          {!topics.length && !adding && <div className="card learn-start"><h2>Nothing here yet</h2><p>Start with one thing you want to get better at, or open a filled-in sample to see how it works. You can delete it whenever you like.</p><div><button className="btn btn-learn" disabled={sampling} onClick={sample}>{sampling ? 'Making it…' : 'Show me a sample'}</button><button className="btn btn-ghost" onClick={() => setAdding(true)}>Start my own</button></div></div>}
          {groups.map(([state, group]) => <section key={state} className="learn-group"><h2>{state}</h2><div className="learn-doors" style={{ '--folder': `${width}px` }}>{group.map(t => <TopicDoor key={t.id} track={t} steps={stepsOf(t)} cover={coverOf(t.id)} onOpen={() => show(t.id)} />)}</div></section>)}
        </div>
        <div>
      {week.length > 0 && (
        <section className="card learn-week"><h3><Star size={16} fill="currentColor" /> This week</h3>
          <ul>{week.map(s => <li key={s.id} className={s.status === 'Done' ? 'done' : ''}><button className="learn-tick" aria-pressed={s.status === 'Done'} aria-label={`Mark ${s.title} as ${s.status === 'Done' ? 'not done' : 'done'}`} onClick={() => tick(s)}>{s.status === 'Done' && '✓'}</button><button className="learn-name" onClick={() => show(s.track_id, s.id)}><b>{s.title}</b><small>{data.tracks.find(t => t.id === s.track_id)?.name.trim()}</small></button></li>)}</ul>
        </section>
      )}
          <Research list={list} userId={userId} onList={t => setData(d => ({ ...d, tracks: [...d.tracks, t] }))} onStarted={t => { setData(d => ({ ...d, tracks: [...d.tracks, t] })); show(t.id) }} />
        </div>
      </div>
    </div>
  )
}
