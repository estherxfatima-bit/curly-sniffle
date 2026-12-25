import { useCallback, useEffect, useRef, useState } from 'react'
import { NavLink, useLocation, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { useBusinessSpaces } from '../hooks/useBusinessSpaces'
import { iso, loadBudgets, loadChallenge, loadGiven, loadMessages, loadPerson, loadRundown, periodNow } from '../lib/partners'
import Invite from '../components/partners/Invite'
import Thread from '../components/partners/Thread'
import Given from '../components/partners/Given'
import Challenge from '../components/partners/Challenge'
import GoalsTab from '../components/partners/GoalsTab'
import { Budget, Consistency, Lists, Rundown, Today } from '../components/partners/WeekTab'

export default function PartnersPage() {
  const { user } = useAuth()
  const { partnerId } = useParams()
  const { spaces, loading } = useBusinessSpaces()
  const [partners, setPartners] = useState(null)
  const [failed, setFailed] = useState(false)
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('accountability_partners').select('partner_id, created_at').eq('user_id', user.id).eq('status', 'accepted')
    if (error) { setFailed(true); return }
    const ids = [...new Set(data.map(p => p.partner_id))]
    const { data: people } = ids.length ? await supabase.from('profiles').select('id, display_name, email').in('id', ids) : { data: [] }
    setPartners(ids.map(id => (people || []).find(p => p.id === id) || { id })); setFailed(false)
  }, [user.id])
  useEffect(() => { load() }, [load]) // eslint-disable-line react-hooks/set-state-in-effect
  if (failed) return <p role="alert">Couldn't load your partners. <button className="pt-link" onClick={load}>Try again</button></p>
  if (!partners || loading) return <p style={{ textAlign: 'center', padding: 40 }}>Loading…</p>
  if (!partners.length) return <div className="pt"><h1>Partners</h1><section className="card pt-first"><h2>Keep each other going</h2><p>Give someone your code, or add theirs. You'll see each other's to-dos, habits and goals, apart from anything marked private.</p><Invite user={user} onAdded={load} /></section></div>
  // The people you share a business with come first.
  const shared = id => spaces.some(s => s.members.some(m => m.user_id === id))
  const nameOf = p => p.display_name || spaces.flatMap(s => s.members).find(m => m.user_id === p.id)?.display_name || p.email?.split('@')[0] || 'Your partner'
  const list = [...partners].sort((a, b) => shared(b.id) - shared(a.id)), partner = list.find(p => p.id === partnerId) || list[0]
  return <Together key={partner.id} user={user} partner={partner.id} name={nameOf(partner)} others={list.map(p => ({ id: p.id, name: nameOf(p) }))} spaces={spaces} />
}

function Together({ user, partner, name, others, spaces }) {
  const me = user.id
  const { search } = useLocation()
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState(false)
  const [problem, setProblem] = useState('')
  const [tab, setTab] = useState('week')
  const [period, setPeriod] = useState(periodNow)
  const [goalId, setGoalId] = useState(null)
  const ticking = useRef(new Set())

  const load = useCallback(async () => {
    try {
      const [mine, theirs, given, messages, challenge, budgets, rundown] = await Promise.all([
        loadPerson(me), loadPerson(partner), loadGiven(me, partner), loadMessages(me, partner), loadChallenge(me, partner),
        loadBudgets(me, partner).catch(() => null), loadRundown(spaces, me, partner).catch(() => null),
      ])
      setData({ people: [mine, theirs], given, messages, challenge, budgets, rundown }); setFailed(false)
    } catch { setFailed(true) }
  }, [me, partner, spaces])
  useEffect(() => {
    load() // eslint-disable-line react-hooks/set-state-in-effect
    const look = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', look)
    window.addEventListener('partners:refresh', load)
    return () => { document.removeEventListener('visibilitychange', look); window.removeEventListener('partners:refresh', load) }
  }, [load])

  // A link to a goal, or to a step in one, opens that goal.
  const wanted = new URLSearchParams(search).get('find')
  const people = data?.people
  useEffect(() => {
    if (!wanted || !people) return
    for (const p of people) {
      const step = p.steps.find(s => s.id === wanted)?.milestone_id || wanted, id = p.milestones.find(m => m.id === step)?.goal_id || wanted, goal = p.goals.find(g => g.id === id)
      if (goal) { setTab('goals'); setPeriod({ year: goal.year, quarter: goal.quarter }); setGoalId(goal.id); return } // eslint-disable-line react-hooks/set-state-in-effect
    }
    setTab('week')
  }, [wanted, people])

  if (failed && !data) return <p role="alert">Couldn't load this page. <button className="pt-link" onClick={load}>Try again</button></p>
  if (!data) return <p style={{ textAlign: 'center', padding: 40 }}>Loading…</p>

  // Ticking your own things. Each one saves before it shows as done.
  async function save(key, work) {
    if (ticking.current.has(key)) return
    ticking.current.add(key); setProblem('')
    let error
    try { ({ error } = await work()) } catch (e) { error = e }
    if (error) setProblem("That didn't save. Check your connection and try again.")
    else await load()
    ticking.current.delete(key)
  }
  const tick = (kind, x) => save(x.id, () => kind === 'habit'
    ? supabase.from('habit_logs').insert({ user_id: me, habit_id: x.id, log_date: iso(new Date()) })
    : supabase.from(kind).update({ complete: !x.complete }).eq('id', x.id))
  const step = (table, x, goal) => save(x.id, async () => {
    const res = await supabase.from(table).update({ complete: !x.complete }).eq('id', x.id)
    if (!res.error && !x.complete) await supabase.from('goals').update({ last_progress_at: new Date().toISOString() }).eq('id', goal.id)
    return res
  })
  async function tell(make) {
    const { data: { session } } = await supabase.auth.getSession()
    const mine = user.user_metadata?.full_name?.split(' ')[0] || user.email?.split('@')[0] || 'Your partner'
    fetch('/api/notify', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` }, body: JSON.stringify({ to_user_id: partner, ...make(mine) }) }).catch(() => {}) // it's saved either way
  }
  const shared = { people, name, partner, me, tick }
  return (
    <div className="pt">
      <header className="pt-head"><h1>You and {name}</h1>{others.length > 1 && <nav aria-label="Partners">{others.map(p => <NavLink key={p.id} to={`/partners/${p.id}`} className={`pt-pill ${p.id === partner ? 'on' : ''}`}>{p.name}</NavLink>)}</nav>}</header>
      <div className="pt-tabs" role="tablist">{[['week', 'This week'], ['goals', 'Goals']].map(([id, label]) => <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>)}</div>
      {(problem || failed) && <p role="alert" className="look-problem">{problem || "Couldn't refresh. What you see may be out of date."}</p>}
      {tab === 'goals' ? <GoalsTab {...shared} period={period} setPeriod={setPeriod} goalId={goalId} setGoalId={setGoalId} messages={data.messages} onSent={load} onStep={step} /> : (
        <div className="pt-grid">
          <div>
            <Today {...shared} />
            <Consistency {...shared} />
            <Given me={me} partner={partner} name={name} given={data.given} tell={tell} onChanged={load} />
            <Challenge mine={people[0]} theirs={people[1]} name={name} challenge={data.challenge} onChanged={load} />
            <Lists {...shared} />
            <Budget budgets={data.budgets} name={name} />
            <Rundown rundown={data.rundown} name={name} />
          </div>
          <aside className="card"><header className="pt-title"><h2>Messages</h2></header><Thread me={me} partner={partner} name={name} messages={data.messages} onSent={load} /></aside>
        </div>
      )}
    </div>
  )
}
