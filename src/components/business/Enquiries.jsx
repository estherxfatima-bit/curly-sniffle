import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { ChevronRight, Plus } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { paths } from '../../lib/business'

const STATUSES = [['enquiry', 'New'], ['talking', 'Talking'], ['proposal', 'Quote sent'], ['trial', 'Trial'], ['won', 'Won'], ['lost', 'Lost']]
const isOpen = e => e.status !== 'won' && e.status !== 'lost'
const pounds = n => `£${Number(n).toLocaleString('en-GB')}`
const BLANK = { title: '', contact: '', channel: '', value: '', status: 'enquiry', next_action: '', next_action_date: '', notes: '' }

// Enquiries are private to the person who logs them, so they only appear in a
// business one person has to themselves. `kind` holds which business it's for.
function useEnquiries(userId, areaId) {
  const [list, setList] = useState(null)
  const [problem, setProblem] = useState('')
  const load = useCallback(() => supabase.from('opportunities').select('*').eq('user_id', userId).eq('kind', areaId).order('created_at', { ascending: false }), [userId, areaId])
  useEffect(() => {
    let live = true
    load().then(({ data, error }) => { if (live) { if (error) setProblem("Your enquiries didn't load. Check your connection and refresh the page."); else setList(data) } })
    return () => { live = false }
  }, [load])
  return { list, setList, problem, setProblem }
}

function Figures({ list }) {
  const won = list.filter(e => e.status === 'won'), closed = list.filter(e => !isOpen(e)), open = list.filter(isOpen)
  const total = l => l.reduce((s, e) => s + Number(e.value || 0), 0)
  const figures = [
    ['Open', open.length, total(open) > 0 && `worth ${pounds(total(open))}`],
    ['Won', won.length, closed.length > 0 && `of ${closed.length} decided`],
    ['Win rate', closed.length ? `${Math.round(won.length / closed.length * 100)}%` : '–', !closed.length && 'once one is won or lost'],
    ['Total won', pounds(total(won))],
  ]
  return <dl className="enquiry-figures">{figures.map(([label, value, note]) => <div key={label}><dt>{label}</dt><dd>{value}</dd>{note && <small>{note}</small>}</div>)}</dl>
}

export function EnquiriesWidget({ area, userId }) {
  const { list, problem } = useEnquiries(userId, area.id)
  const next = (list || []).filter(e => isOpen(e) && e.next_action_date).sort((a, b) => a.next_action_date.localeCompare(b.next_action_date)).slice(0, 3)
  return (
    <section className="card" aria-label="Enquiries">
      <div className="flex items-center gap-2 mb-2"><h3 style={{ flex: 1 }}>Enquiries</h3><Link to={paths.area(area.id, 'enquiries')} className="business-more">Open <ChevronRight size={13} /></Link></div>
      {problem && <p role="alert">{problem}</p>}
      {list && <Figures list={list} />}
      {next.map(e => <Link key={e.id} to={paths.area(area.id, 'enquiries')} className="business-row"><span>{e.next_action || e.title}<small>{e.title}</small></span><small>{format(parseISO(e.next_action_date), 'd MMM')}</small></Link>)}
    </section>
  )
}

function Form({ start, onSave, onClose, onDelete }) {
  const [form, setForm] = useState(() => Object.fromEntries(Object.entries(BLANK).map(([k, v]) => [k, start?.[k] ?? v])))
  const [busy, setBusy] = useState(false)
  const [sure, setSure] = useState(false)
  const field = (k, label, props) => <label>{label}<input value={form[k]} onChange={e => setForm({ ...form, [k]: e.target.value })} {...props} /></label>
  async function submit(e) {
    e.preventDefault()
    if (!form.title.trim() || busy) return
    setBusy(true)
    const patch = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, typeof v === 'string' ? v.trim() || null : v]))
    if (!await onSave({ ...patch, value: patch.value === null ? null : Number(patch.value) })) setBusy(false)
  }
  return (
    <form className="enquiry-form" onSubmit={submit}>
      {field('title', 'What is it?', { autoFocus: true, placeholder: 'Brand film for a skincare label' })}
      {field('contact', 'Who')}
      {field('channel', 'Came from', { placeholder: 'Instagram, email, a friend' })}
      {field('value', 'Worth £', { type: 'number', min: 0, step: '0.01' })}
      <label>Where it's at<select value={form.status} onChange={e => setForm({ ...form, status: e.target.value })}>{STATUSES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
      {field('next_action', 'Next step', { placeholder: 'Send day rate' })}
      {field('next_action_date', 'By', { type: 'date' })}
      <label className="wide">Notes<textarea rows={3} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} /></label>
      <div className="wide">
        <button className="btn btn-business btn-sm" disabled={!form.title.trim() || busy}>{start ? 'Save' : 'Add'}</button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>Cancel</button>
        {onDelete && (sure ? <span>Delete this enquiry? <button type="button" onClick={onDelete}>Delete</button> <button type="button" onClick={() => setSure(false)}>Keep</button></span> : <span><button type="button" onClick={() => setSure(true)}>Delete</button></span>)}
      </div>
    </form>
  )
}

export default function Enquiries({ area, userId }) {
  const { list, setList, problem, setProblem } = useEnquiries(userId, area.id)
  const [editing, setEditing] = useState(null) // 'new', or the one that's open
  const [show, setShow] = useState('open')
  const today = format(new Date(), 'yyyy-MM-dd')

  async function save(id, patch) {
    const values = { ...patch, updated_at: new Date().toISOString() }
    const query = id ? supabase.from('opportunities').update(values).eq('id', id) : supabase.from('opportunities').insert({ ...values, user_id: userId, kind: area.id })
    const { data, error } = await query.select().single()
    if (error) { setProblem("That didn't save. Check your connection and try again."); return false }
    setList(l => (id ? l.map(e => (e.id === id ? data : e)) : [data, ...l])); setProblem('')
    return true
  }
  async function remove(id) {
    const { error } = await supabase.from('opportunities').delete().eq('id', id)
    if (error) return setProblem("That didn't delete. Check your connection and try again.")
    setList(l => l.filter(e => e.id !== id)); setEditing(null); setProblem('')
  }
  const shut = () => setEditing(null)
  const saveAndShut = id => async patch => { const ok = await save(id, patch); if (ok) shut(); return ok }
  const views = { open: ['Open', isOpen], won: ['Won', e => e.status === 'won'], lost: ['Lost', e => e.status === 'lost'] }
  const shown = (list || []).filter(views[show][1]).sort((a, b) => (show === 'open' ? (a.next_action_date || '9').localeCompare(b.next_action_date || '9') : 0))

  return (
    <section aria-label="Enquiries">
      {problem && <p role="alert" className="enquiry-problem">{problem}</p>}
      {!list ? !problem && <p>Loading…</p> : <>
        <Figures list={list} />
        <div className="enquiry-bar">
          <div role="group" aria-label="Which enquiries">{Object.entries(views).map(([id, [label, is]]) => <button key={id} className="business-chip" aria-pressed={show === id} onClick={() => setShow(id)}>{label} {list.filter(is).length}</button>)}</div>
          <button className="btn btn-business btn-sm" onClick={() => setEditing('new')}><Plus size={14} /> Add enquiry</button>
        </div>
        <div className="card enquiry-list">
          {editing === 'new' && <Form onSave={saveAndShut(null)} onClose={shut} />}
          {!shown.length && editing !== 'new' && <p>{list.length ? `Nothing ${views[show][0].toLowerCase()} right now.` : 'No enquiries yet. Add each one that comes in, even the small ones, and your win rate builds up here.'}</p>}
          {shown.map(e => {
            const late = isOpen(e) && e.next_action_date && e.next_action_date < today
            return editing === e.id ? <Form key={e.id} start={e} onSave={saveAndShut(e.id)} onClose={shut} onDelete={() => remove(e.id)} /> : (
              <div key={e.id} className="enquiry">
                <button onClick={() => setEditing(e.id)}><b>{e.title}</b><small>{[e.contact, e.channel && `from ${e.channel}`].filter(Boolean).join(', ') || 'Add who it was'}</small></button>
                <span className={late ? 'late' : ''}>{isOpen(e) && (e.next_action || e.next_action_date ? <>{e.next_action}{e.next_action_date && <small>{late ? 'Was due' : 'By'} {format(parseISO(e.next_action_date), 'd MMM')}</small>}</> : <small>No next step</small>)}</span>
                <strong>{e.value != null && pounds(e.value)}</strong>
                <select aria-label={`Where ${e.title} is at`} value={e.status} onChange={x => save(e.id, { status: x.target.value })}>{STATUSES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select>
              </div>
            )
          })}
        </div>
      </>}
    </section>
  )
}
