import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { useBusinessSpaces } from '../../hooks/useBusinessSpaces'
import { paths } from '../../lib/business'
import { pullBusinessItem } from '../../lib/businessPull'
import { acceptGiven, declineGiven } from '../../lib/partners'
import { PRIORITY_LABELS } from '../../lib/constants'
import WhenPicker from './WhenPicker'
import DueLabel from '../business/DueLabel'

const EVERY = 60 * 1000
const update = (table, id, patch) => supabase.from(table).update(patch).eq('id', id).then(r => r.error)

// Everything someone has asked you to do and you haven't answered: business
// tasks given to you, and tasks from a partner. One list, at the top of the
// dashboard. The Business page shows just the business ones.
export default function Requests({ businessOnly, onChanged }) {
  const { user, session } = useAuth()
  const { spaces, loading } = useBusinessSpaces()
  const [asks, setAsks] = useState([])
  const [returning, setReturning] = useState(null) // { id, why }
  const [saidYes, setSaidYes] = useState(null) // the one you're choosing a time for
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    const shared = spaces.some(s => s.members.length > 1)
    const [business, partner] = await Promise.all([
      shared ? supabase.from('business_items').select('*').eq('owner_id', user.id).eq('done', false).not('asked_by', 'is', null).order('asked_at') : { data: [] },
      businessOnly ? { data: [] } : supabase.from('partner_assignments').select('*').eq('to_user_id', user.id).eq('status', 'pending').order('created_at'),
    ])
    const tasks = business.data || [], given = partner.data || []
    const [areas, people] = await Promise.all([
      tasks.length ? supabase.from('business_areas').select('id, name') : { data: [] },
      given.length ? supabase.from('profiles').select('id, display_name, email').in('id', [...new Set(given.map(a => a.from_user_id))]) : { data: [] },
    ])
    setAsks([
      ...tasks.map(t => {
        const space = spaces.find(s => s.id === t.space_id), name = id => space?.members.find(m => m.user_id === id)?.display_name
        const asker = name(t.asked_by), put = patch => update('business_items', t.id, patch)
        return {
          id: t.id, title: t.title, note: t.detail, due: t, from: asker || 'someone who left', about: areas.data?.find(a => a.id === t.area_id)?.name, link: paths.task(t), me: name(user.id),
          accept: () => put({ asked_by: null }),
          priority: t.priority_level,
          plan: async when => await put({ asked_by: null }) || (await pullBusinessItem(t, { ...when, userId: user.id, spaceName: space?.name })).error,
          giveBack: async why => await put({ owner_id: asker ? t.asked_by : null }) || (why ? (await supabase.from('business_comments').insert({ space_id: t.space_id, item_id: t.id, user_id: user.id, body: why })).error : null),
          alreadyDone: () => put({ asked_by: null, done: true }),
          answer: { to_user_id: t.asked_by, type: 'business_task', link: paths.task(t), space_id: t.space_id },
        }
      }),
      ...given.map(a => {
        const p = (people.data || []).find(x => x.id === a.from_user_id)
        return {
          id: a.id, title: a.text, note: a.note, due: { due_date: a.due_date, kind: 'task' }, from: p?.display_name || p?.email?.split('@')[0] || 'your partner', about: null, link: `/partners/${a.from_user_id}?find=${a.id}`, me: user.user_metadata?.full_name?.split(' ')[0] || user.email?.split('@')[0],
          priority: a.priority_level,
          plan: when => acceptGiven(a, user.id, when),
          giveBack: why => declineGiven(a, why),
          answer: { to_user_id: a.from_user_id, type: 'task_assigned', link: `/partners/${user.id}?find=${a.id}` },
        }
      }),
    ])
  }, [user, spaces, businessOnly])

  useEffect(() => {
    if (loading) return
    load() // eslint-disable-line react-hooks/set-state-in-effect
    const look = () => { if (document.visibilityState === 'visible') load() }
    const timer = setInterval(look, EVERY)
    document.addEventListener('visibilitychange', look)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', look) }
  }, [loading, load])

  if (!asks.length) return null

  async function reply(ask, work, title, body) {
    setBusy(ask.id)
    setError('')
    const problem = await work()
    if (problem) setError(`That didn't save: ${problem.message}`)
    else {
      fetch('/api/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` },
        body: JSON.stringify({ ...ask.answer, title, body, source_id: `answer:${ask.id}:${crypto.randomUUID()}` }),
      }).catch(() => {}) // the answer itself is saved either way
      window.dispatchEvent(new CustomEvent('todos:refresh'))
      window.dispatchEvent(new CustomEvent('tasks:refresh'))
    }
    setBusy(null)
    setReturning(null)
    setSaidYes(null)
    await load()
    onChanged?.()
  }
  const yes = (ask, work) => reply(ask, work, `${ask.me} accepted your task`, ask.title)
  const no = (ask, why) => reply(ask, () => ask.giveBack(why), `${ask.me} can't take this one`, why ? `${ask.title}: ${why}` : ask.title)
  const done = ask => reply(ask, ask.alreadyDone, `${ask.me} already did this`, ask.title)

  return (
    <section className={`business-requests ${businessOnly ? '' : 'everywhere'}`} aria-label="Task requests" data-find="requests">
      <h2>{asks.length === 1 ? `${asks[0].from[0].toUpperCase()}${asks[0].from.slice(1)} asked you to do this` : `${asks.length} tasks you've been asked to do`}</h2>
      {error && <p role="alert" style={{ color: 'var(--danger)', fontSize: 14 }}>{error}</p>}
      {asks.map(ask => (
        <article key={ask.id}>
          <div>
            <Link to={ask.link}>{ask.title}</Link>
            <p>{[asks.length > 1 && `From ${ask.from}`, ask.about, ask.priority && `${PRIORITY_LABELS[ask.priority]} priority`].filter(Boolean).join(', ')} <DueLabel item={ask.due} plain={asks.length === 1 && !ask.about && !ask.priority} /></p>
            {ask.note && <p className="business-one-line">{ask.note}</p>}
          </div>
          {returning?.id === ask.id ? (
            <form className="flex gap-2 wrap" onSubmit={e => { e.preventDefault(); no(ask, returning.why.trim()) }}>
              <input autoFocus value={returning.why} onChange={e => setReturning({ id: ask.id, why: e.target.value })} aria-label="Why not" placeholder="Why not? (optional)" maxLength={300} />
              <button className="btn btn-sm btn-business" disabled={busy === ask.id}>Send it back</button><button type="button" className="btn btn-sm btn-ghost" onClick={() => setReturning(null)}>Cancel</button>
            </form>
          ) : saidYes === ask.id ? (
            <WhenPicker busy={busy === ask.id} onPick={when => yes(ask, () => ask.plan(when))} onLater={ask.accept && (() => yes(ask, ask.accept))} onCancel={() => setSaidYes(null)} />
          ) : (
            <div className="flex gap-2 wrap">
              <button className="btn btn-sm btn-business" disabled={busy === ask.id} onClick={() => setSaidYes(ask.id)}>Accept</button>
              {ask.alreadyDone && <button className="btn btn-sm btn-ghost" disabled={busy === ask.id} onClick={() => done(ask)}>Already done</button>}
              <button className="btn btn-sm btn-ghost" disabled={busy === ask.id} onClick={() => setReturning({ id: ask.id, why: '' })}>Can't do it</button>
            </div>
          )}
        </article>
      ))}
    </section>
  )
}
