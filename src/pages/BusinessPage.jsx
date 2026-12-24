import { useState, useEffect, useCallback } from 'react'
import { Navigate, Link, NavLink, useParams } from 'react-router-dom'
import { format, startOfWeek } from 'date-fns'
import { Plus, Flame } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { useBusinessMembers } from '../hooks/useBusinessMembers'
import { AREAS, AREA_BY_ID, isPressing, sortTasks } from '../lib/business'
import { pullBusinessItem, loadPulledIds } from '../lib/businessPull'
import AreaCard from '../components/business/AreaCard'
import AreaDetail from '../components/business/AreaDetail'
import MoneyPanel from '../components/business/MoneyPanel'
import TaskRow from '../components/business/TaskRow'
import ItemModal from '../components/business/ItemModal'

const planDates = () => ({
  today: format(new Date(), 'yyyy-MM-dd'),
  week: format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd'),
})

// Shared by every business member. /business is the overview of everything;
// /business/:areaId is one business in full.
export default function BusinessPage() {
  const { user } = useAuth()
  const { areaId } = useParams()
  const area = AREA_BY_ID[areaId]
  const { members, isMember, loading: membersLoading } = useBusinessMembers()
  const [items, setItems] = useState([])
  const [status, setStatus] = useState({})
  const [numbers, setNumbers] = useState([])
  const [months, setMonths] = useState([])
  const [pulled, setPulled] = useState({ today: [], week: [] })
  const [goals, setGoals] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [owner, setOwner] = useState('all')
  const [modal, setModal] = useState(null)
  const [showDone, setShowDone] = useState(false)

  const load = useCallback(async () => {
    const dates = planDates()
    const [i, s, n, g, m, today, week] = await Promise.all([
      supabase.from('business_items').select('*').order('created_at'),
      supabase.from('business_status').select('*'),
      supabase.from('business_numbers').select('*').order('sort_order'),
      supabase.from('goals').select('id, user_id, primary_goal, level, quarter, year').eq('category', 'Business').in('user_id', members.map(m => m.user_id)),
      supabase.from('business_months').select('*').order('month'),
      loadPulledIds({ to: 'today', date: dates.today, userId: user.id }),
      loadPulledIds({ to: 'week', date: dates.week, userId: user.id }),
    ])
    const failed = i.error || s.error || n.error || m.error
    setError(failed ? `Couldn't load everything: ${failed.message}` : '')
    if (!failed) {
      setItems(i.data)
      setStatus(Object.fromEntries(s.data.map(r => [r.area, r])))
      setNumbers(n.data)
      setMonths(m.data)
      setPulled({ today, week })
      setGoals(g.data || [])
    }
    setLoading(false)
  }, [members, user.id])

  // Load, then refresh when the tab is reopened so the other person's changes show up.
  useEffect(() => {
    if (!isMember) return
    load() // eslint-disable-line react-hooks/set-state-in-effect
    const onVisible = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [isMember, load])

  if (membersLoading) return <p style={{ textAlign: 'center', padding: 40 }}>Loading…</p>
  if (!isMember) return <Navigate to="/" replace />
  if (areaId && !area) return <Navigate to="/business" replace />

  const ownerFilter = i => owner === 'all' || !i.owner_id || i.owner_id === owner
  const pressing = items.filter(i => isPressing(i) && ownerFilter(i)).sort(sortTasks)
  const done = items.filter(i => i.kind === 'task' && i.done && (!area || i.area === area.id)).sort((a, b) => (a.done_at < b.done_at ? 1 : -1))
  const nameOf = id => members.find(m => m.user_id === id)?.display_name

  async function notifyOwner(item) {
    if (!item.owner_id || item.owner_id === user.id) return
    const { data: { session } } = await supabase.auth.getSession()
    fetch('/api/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` },
      body: JSON.stringify({
        to_user_id: item.owner_id,
        type: 'business_task',
        title: `${nameOf(user.id)} gave you a business task`,
        body: item.title,
        link: '/business',
        source_id: `business_task:${item.id}:${item.owner_id}`,
      }),
    }).catch(() => {}) // the task is saved either way
  }

  async function saveItem(values) {
    const now = new Date().toISOString()
    const before = modal
    const query = before.id
      ? supabase.from('business_items').update({ ...values, updated_at: now }).eq('id', before.id)
      : supabase.from('business_items').insert({ ...values, created_by: user.id })
    const { data, error: err } = await query.select().single()
    if (err) return `Couldn't save: ${err.message}`
    setItems(prev => before.id ? prev.map(i => i.id === data.id ? data : i) : [...prev, data])
    if (data.owner_id !== before.owner_id) notifyOwner(data)
    setModal(null)
    return null
  }

  async function deleteItem() {
    if (!confirm('Delete this for both of you?')) return
    const { error: err } = await supabase.from('business_items').delete().eq('id', modal.id)
    if (err) { setError(`Couldn't delete: ${err.message}`); return }
    setItems(prev => prev.filter(i => i.id !== modal.id))
    setModal(null)
  }

  async function toggle(item) {
    const patch = { done: !item.done, done_at: item.done ? null : new Date().toISOString(), updated_at: new Date().toISOString() }
    const { error: err } = await supabase.from('business_items').update(patch).eq('id', item.id)
    if (err) { setError(`Couldn't update: ${err.message}`); return }
    setItems(prev => prev.map(i => i.id === item.id ? { ...i, ...patch } : i))
    // Tick off my own pulled copies as well
    if (patch.done) {
      await Promise.all(['daily_todos', 'weekly_tasks'].map(t =>
        supabase.from(t).update({ complete: true }).eq('user_id', user.id).eq('business_item_id', item.id).eq('complete', false)))
    }
  }

  async function pull(item, to) {
    const { error: err } = await pullBusinessItem(item, { to, date: planDates()[to], userId: user.id })
    if (err) { setError(`Couldn't pull it in: ${err.message}`); return }
    setPulled(prev => ({ ...prev, [to]: [...prev[to], item.id] }))
  }

  async function saveMonth(area_, values) {
    const { data, error: err } = await supabase.from('business_months')
      .upsert({ area: area_, ...values, updated_at: new Date().toISOString() }, { onConflict: 'area,month' }).select().single()
    if (err) { setError(`Couldn't save: ${err.message}`); return false }
    setMonths(prev => [...prev.filter(m => m.id !== data.id), data])
    return true
  }

  async function deleteMonth(row) {
    if (!confirm(`Delete ${row.month.slice(0, 7)}?`)) return
    const { error: err } = await supabase.from('business_months').delete().eq('id', row.id)
    if (err) { setError(`Couldn't delete: ${err.message}`); return }
    setMonths(prev => prev.filter(m => m.id !== row.id))
  }

  async function saveStatus(area, values) {
    const { data, error: err } = await supabase.from('business_status')
      .upsert({ area, ...values, updated_by: user.id, updated_at: new Date().toISOString() }).select().single()
    if (err) { setError(`Couldn't save: ${err.message}`); return false }
    setStatus(prev => ({ ...prev, [area]: data }))
    return true
  }

  async function saveNumbers(area, rows) {
    const current = numbers.filter(n => n.area === area)
    const clean = rows.map(r => ({ ...r, label: r.label.trim(), value: r.value.trim() }))
    const kept = clean.filter(r => r.label && r.value)
    const removed = current.filter(n => !kept.some(r => r.id === n.id))
    const changed = kept
      .map((r, idx) => ({ ...r, idx, old: current.find(n => n.id === r.id) }))
      .filter(r => !r.old || r.old.label !== r.label || r.old.value !== r.value)
    const updated_at = new Date().toISOString()
    const results = await Promise.all([
      ...removed.map(n => supabase.from('business_numbers').delete().eq('id', n.id)),
      ...changed.map(r => r.id
        ? supabase.from('business_numbers').update({ label: r.label, value: r.value, updated_at }).eq('id', r.id)
        : supabase.from('business_numbers').insert({ area, label: r.label, value: r.value, sort_order: r.idx, updated_at })),
    ])
    const failed = results.find(r => r.error)
    if (removed.length || changed.length) await load()
    if (failed) { setError(`Couldn't save a number: ${failed.error.message}`); return false }
    return true
  }

  const money = id => (
    <MoneyPanel key={id} areaId={id} rows={months.filter(m => m.area === id)} onSave={v => saveMonth(id, v)} onDelete={deleteMonth} />
  )

  return (
    <div style={{ '--section-tab-color': 'var(--business)' }}>
      <div className="page-header header-business">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 style={area ? { color: area.color } : undefined}>{area ? area.label : 'Business'}</h1>
            <p>Shared by {members.map(m => m.display_name).join(' & ')}</p>
          </div>
          <button className="btn btn-business btn-sm" style={{ flexShrink: 0 }} onClick={() => setModal({ area: area?.id || 'cleaning', kind: 'task' })}>
            <Plus size={14} /> Add
          </button>
        </div>
      </div>

      {error && <p role="alert" className="card card-sm mb-4" style={{ color: 'var(--danger)', fontSize: 13 }}>{error}</p>}

      {loading ? <p style={{ textAlign: 'center', padding: 40 }}>Loading…</p> : (
        <>
          <nav className="tab-bar" aria-label="Business sections">
            <NavLink to="/business" end className={({ isActive }) => `tab-item ${isActive ? 'active' : ''}`} style={{ textDecoration: 'none' }}>Overview</NavLink>
            {AREAS.map(a => (
              <NavLink key={a.id} to={`/business/${a.id}`} className={({ isActive }) => `tab-item ${isActive ? 'active' : ''}`} style={{ textDecoration: 'none', '--section-tab-color': a.color }}>{a.label}</NavLink>
            ))}
          </nav>

          {area ? (
            <AreaDetail
              key={area.id} area={area} status={status[area.id]} members={members} pulled={pulled}
              items={items.filter(i => i.area === area.id)} numbers={numbers.filter(n => n.area === area.id)} money={money(area.id)}
              onSaveStatus={saveStatus} onSaveNumbers={saveNumbers}
              onAdd={(a, kind) => setModal({ area: a, kind })} onEdit={setModal} onToggle={toggle} onPull={pull}
            />
          ) : (
            <>
              <section className="card mb-5" aria-label="Pressing">
                <div className="flex items-center gap-2 wrap" style={{ marginBottom: 6 }}>
                  <h2 className="flex items-center gap-2" style={{ fontSize: '1.35rem', flex: 1 }}><Flame size={17} color="var(--danger)" /> Pressing</h2>
                  <select value={owner} onChange={e => setOwner(e.target.value)} aria-label="Whose tasks" style={{ width: 'auto', fontSize: 12, padding: '5px 8px' }}>
                    <option value="all">Everyone</option>
                    {members.map(m => <option key={m.user_id} value={m.user_id}>{m.user_id === user.id ? 'Mine' : m.display_name}</option>)}
                  </select>
                </div>
                {pressing.length === 0
                  ? <p style={{ fontSize: 13, fontStyle: 'italic' }}>Nothing pressing. Anything overdue, due within 3 days or flagged shows up here.</p>
                  : pressing.map(i => <TaskRow key={i.id} item={i} members={members} pulled={pulled} showArea onToggle={toggle} onEdit={setModal} onPull={pull} />)}
              </section>

              <div className="mb-5" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))', gap: 20 }}>
                {AREAS.map(a => (
                  <AreaCard key={a.id} area={a} status={status[a.id]} items={items.filter(i => i.area === a.id)} numbers={numbers.filter(n => n.area === a.id)} />
                ))}
              </div>

              <div className="mb-5">{money('company')}</div>
            </>
          )}

          {!area && goals.length > 0 && (
            <section className="card mb-5" aria-label="Business goals">
              <div className="flex items-center justify-between mb-3">
                <h3>Business goals</h3>
                <Link to="/goals" style={{ fontSize: 12, color: 'var(--business)', textDecoration: 'none' }}>Goals →</Link>
              </div>
              {goals.map(g => (
                <p key={g.id} style={{ fontSize: 13, padding: '5px 0', color: 'var(--text)' }}>
                  {g.primary_goal} <span style={{ color: 'var(--text-3)', fontSize: 11 }}>· {g.level === 'yearly' ? g.year : `${g.quarter} ${g.year}`} · {nameOf(g.user_id)}</span>
                </p>
              ))}
            </section>
          )}

          {done.length > 0 && (
            <section>
              <button className="btn btn-sm btn-ghost" aria-expanded={showDone} onClick={() => setShowDone(v => !v)}>
                {showDone ? 'Hide' : 'Show'} done ({done.length})
              </button>
              {showDone && <div className="card" style={{ marginTop: 12 }}>
                {done.slice(0, 30).map(i => <TaskRow key={i.id} item={i} members={members} showArea onToggle={toggle} onEdit={setModal} />)}
              </div>}
            </section>
          )}
        </>
      )}

      {modal && <ItemModal key={modal.id || 'new'} item={modal} members={members} onSave={saveItem} onDelete={deleteItem} onClose={() => setModal(null)} />}
    </div>
  )
}
