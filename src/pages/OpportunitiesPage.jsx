import { useState, useEffect } from 'react'
import { format, isBefore, startOfToday, parseISO } from 'date-fns'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { OPPORTUNITY_KINDS, OPPORTUNITY_STATUSES, OPPORTUNITY_STATUS_LABELS } from '../lib/constants'
import { Plus, Trash2, ChevronDown, ChevronRight, CalendarClock } from 'lucide-react'

const KIND_COLORS = {
  Creative: 'var(--creative)',
  Business: 'var(--business)',
  Career:   'var(--career)',
  Other:    'var(--text-3)',
}

const STATUS_BADGE = {
  enquiry:  'badge-muted',
  talking:  'badge-warning',
  proposal: 'badge-warning',
  trial:    'badge-career',
  won:      'badge-success',
  lost:     'badge-muted',
}

const OPEN_STATUSES = ['enquiry', 'talking', 'proposal', 'trial']
const FILTERS = ['Open', 'Won', 'Lost', 'All']

function OpportunitiesDecoration() {
  return (
    <svg width="100" height="70" viewBox="0 0 100 70" fill="none">
      <path d="M15 15 H85 L60 40 V60 L40 52 V40 Z" stroke="currentColor" strokeWidth="1.5" opacity="0.28" />
    </svg>
  )
}

const EMPTY = { title: '', kind: OPPORTUNITY_KINDS[0], contact: '', channel: '', value: '', next_action: '', next_action_date: '' }

// Opportunity log: every enquiry, lead and pitch, from first contact to paid.
export default function OpportunitiesPage() {
  const { user } = useAuth()
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState('Open')
  const [draft, setDraft] = useState(EMPTY)
  const [showAdd, setShowAdd] = useState(false)
  const [open, setOpen] = useState(null)

  useEffect(() => { if (user) load() }, [user])

  async function load() {
    setLoading(true)
    const { data, error } = await supabase
      .from('opportunities').select('*').eq('user_id', user.id)
      .order('updated_at', { ascending: false })
    if (error) console.error(error)
    setItems(data || [])
    setLoading(false)
  }

  async function add() {
    const title = draft.title.trim()
    if (!title) return
    const row = {
      user_id: user.id,
      title,
      kind: draft.kind,
      contact: draft.contact.trim() || null,
      channel: draft.channel.trim() || null,
      value: draft.value === '' ? null : Number(draft.value),
      next_action: draft.next_action.trim() || null,
      next_action_date: draft.next_action_date || null,
    }
    const { data, error } = await supabase.from('opportunities').insert(row).select().single()
    if (error) { alert(`Couldn't add: ${error.message}`); return }
    setItems(prev => [data, ...prev])
    setDraft(EMPTY)
    setShowAdd(false)
  }

  async function update(id, patch) {
    const updated_at = new Date().toISOString()
    const { error } = await supabase.from('opportunities').update({ ...patch, updated_at }).eq('id', id)
    if (error) { alert(`Couldn't update: ${error.message}`); return }
    setItems(prev => prev.map(i => i.id === id ? { ...i, ...patch, updated_at } : i))
  }

  async function remove(id) {
    if (!confirm('Delete this opportunity?')) return
    const { error } = await supabase.from('opportunities').delete().eq('id', id)
    if (error) { alert(`Couldn't delete: ${error.message}`); return }
    setItems(prev => prev.filter(i => i.id !== id))
  }

  const filtered = items.filter(i => {
    if (filter === 'Open') return OPEN_STATUSES.includes(i.status)
    if (filter === 'Won') return i.status === 'won'
    if (filter === 'Lost') return i.status === 'lost'
    return true
  })

  const openCount = items.filter(i => OPEN_STATUSES.includes(i.status)).length
  const wonCount = items.filter(i => i.status === 'won').length
  const closed = items.filter(i => i.status === 'won' || i.status === 'lost').length
  const winRate = closed ? Math.round((wonCount / closed) * 100) : null
  const wonValue = items.filter(i => i.status === 'won').reduce((s, i) => s + Number(i.value || 0), 0)
  const today = startOfToday()
  const overdue = items.filter(i => OPEN_STATUSES.includes(i.status) && i.next_action_date && isBefore(parseISO(i.next_action_date), today))
  const needsNextStep = items.filter(i => OPEN_STATUSES.includes(i.status) && !i.next_action)

  return (
    <div>
      <div className="page-header header-creative mb-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1>Opportunities</h1>
            <p>Every enquiry, lead and pitch — from first message to paid</p>
          </div>
          <button className="btn btn-creative btn-sm" style={{ color: '#fff', flexShrink: 0 }} onClick={() => setShowAdd(v => !v)}>
            <Plus size={14} /> Log opportunity
          </button>
        </div>
        <div className="page-header-decoration" style={{ color: 'var(--creative)' }}><OpportunitiesDecoration /></div>
      </div>

      <div className="grid-4 mb-5" style={{ gap: 12 }}>
        {[
          ['Open', openCount],
          ['Won', wonCount],
          ['Win rate', winRate == null ? '—' : `${winRate}%`],
          ['Won value', wonValue ? `£${wonValue.toLocaleString()}` : '—'],
        ].map(([label, val]) => (
          <div key={label} className="card" style={{ padding: '10px 14px' }}>
            <p className="mono" style={{ fontSize: 9, color: 'var(--text-3)' }}>{label.toUpperCase()}</p>
            <p style={{ fontFamily: 'var(--font-serif)', fontSize: 22, fontWeight: 700 }}>{val}</p>
          </div>
        ))}
      </div>

      {(overdue.length > 0 || needsNextStep.length > 0) && (
        <div className="card mb-5" style={{ borderLeft: '3px solid var(--warning)', padding: '10px 14px' }}>
          {overdue.length > 0 && (
            <p style={{ fontSize: 13 }}>
              <strong>{overdue.length}</strong> follow-up{overdue.length === 1 ? ' is' : 's are'} overdue: {overdue.map(i => i.title).join(', ')}.
            </p>
          )}
          {needsNextStep.length > 0 && (
            <p style={{ fontSize: 13, marginTop: overdue.length ? 4 : 0 }}>
              <strong>{needsNextStep.length}</strong> open lead{needsNextStep.length === 1 ? ' has' : 's have'} no next step yet.
            </p>
          )}
        </div>
      )}

      {showAdd && (
        <div className="card mb-5">
          <div className="flex gap-2 wrap mb-2">
            <input value={draft.title} onChange={e => setDraft(d => ({ ...d, title: e.target.value }))} placeholder="What is it? e.g. Brand film for a skincare label" style={{ flex: 2, minWidth: 220, fontSize: 13 }} autoFocus />
            <select value={draft.kind} onChange={e => setDraft(d => ({ ...d, kind: e.target.value }))} style={{ width: 'auto', fontSize: 13 }}>
              {OPPORTUNITY_KINDS.map(k => <option key={k}>{k}</option>)}
            </select>
          </div>
          <div className="flex gap-2 wrap mb-2">
            <input value={draft.contact} onChange={e => setDraft(d => ({ ...d, contact: e.target.value }))} placeholder="Who (name or company)" style={{ flex: 1, minWidth: 160, fontSize: 13 }} />
            <input value={draft.channel} onChange={e => setDraft(d => ({ ...d, channel: e.target.value }))} placeholder="Came from (TikTok, email, referral…)" style={{ flex: 1, minWidth: 160, fontSize: 13 }} />
            <input type="number" value={draft.value} onChange={e => setDraft(d => ({ ...d, value: e.target.value }))} placeholder="Value £" style={{ width: 110, fontSize: 13 }} />
          </div>
          <div className="flex gap-2 wrap">
            <input value={draft.next_action} onChange={e => setDraft(d => ({ ...d, next_action: e.target.value }))} onKeyDown={e => e.key === 'Enter' && add()} placeholder="Next step (e.g. send day rate)" style={{ flex: 1, minWidth: 200, fontSize: 13 }} />
            <input type="date" value={draft.next_action_date} onChange={e => setDraft(d => ({ ...d, next_action_date: e.target.value }))} style={{ width: 'auto', fontSize: 13 }} />
            <button className="btn btn-creative btn-sm" style={{ color: '#fff' }} onClick={add}>Add</button>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 mb-4">
        {FILTERS.map(f => (
          <button key={f} onClick={() => setFilter(f)} className={`btn btn-sm ${filter === f ? 'btn-creative' : 'btn-ghost'}`} style={filter === f ? { color: '#fff' } : {}}>
            {f}
          </button>
        ))}
      </div>

      {loading ? (
        <p style={{ textAlign: 'center', padding: 40, color: 'var(--text-3)' }}>Loading…</p>
      ) : filtered.length === 0 ? (
        <p style={{ textAlign: 'center', padding: 40, color: 'var(--text-3)', fontStyle: 'italic' }}>
          {items.length === 0 ? 'No opportunities yet. Log every enquiry here, even small ones — it shows you what’s working.' : 'Nothing in this view.'}
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {filtered.map(item => {
            const isOpen = open === item.id
            const late = OPEN_STATUSES.includes(item.status) && item.next_action_date && isBefore(parseISO(item.next_action_date), today)
            return (
              <div key={item.id} className="card" style={{ padding: '12px 16px', borderLeft: `3px solid ${KIND_COLORS[item.kind] || 'var(--text-3)'}` }}>
                <div className="flex items-center gap-3">
                  <button onClick={() => setOpen(isOpen ? null : item.id)} className="btn-icon" style={{ padding: 0 }} aria-label={isOpen ? 'Collapse' : 'Expand'}>
                    {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  </button>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: 14, fontWeight: 500 }}>{item.title}</p>
                    <p style={{ fontFamily: 'var(--font-mono)', fontSize: 10, color: 'var(--text-3)', marginTop: 2 }}>
                      <span style={{ color: KIND_COLORS[item.kind] }}>{item.kind.toUpperCase()}</span>
                      {item.contact && ` · ${item.contact}`}
                      {item.channel && ` · via ${item.channel}`}
                      {item.value != null && ` · £${Number(item.value).toLocaleString()}`}
                    </p>
                    {item.next_action && OPEN_STATUSES.includes(item.status) && (
                      <p className="flex items-center gap-1" style={{ fontSize: 12, color: late ? 'var(--warning)' : 'var(--text-2)', marginTop: 4 }}>
                        <CalendarClock size={11} /> {item.next_action}
                        {item.next_action_date && ` · ${format(parseISO(item.next_action_date), 'd MMM')}`}
                        {late && ' (overdue)'}
                      </p>
                    )}
                  </div>
                  <select
                    value={item.status}
                    onChange={e => update(item.id, { status: e.target.value })}
                    className={`badge ${STATUS_BADGE[item.status]}`}
                    style={{ width: 'auto', fontSize: 11, padding: '3px 6px', border: 'none' }}
                    aria-label="Status"
                  >
                    {OPPORTUNITY_STATUSES.map(s => <option key={s} value={s}>{OPPORTUNITY_STATUS_LABELS[s]}</option>)}
                  </select>
                  <button className="btn-icon btn-sm" onClick={() => remove(item.id)} title="Delete"><Trash2 size={13} /></button>
                </div>

                {isOpen && (
                  <OpportunityDetails item={item} onSave={patch => update(item.id, patch)} />
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function OpportunityDetails({ item, onSave }) {
  const [form, setForm] = useState({
    contact: item.contact || '',
    channel: item.channel || '',
    value: item.value ?? '',
    next_action: item.next_action || '',
    next_action_date: item.next_action_date || '',
    notes: item.notes || '',
  })
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }))

  function save() {
    onSave({
      contact: form.contact.trim() || null,
      channel: form.channel.trim() || null,
      value: form.value === '' ? null : Number(form.value),
      next_action: form.next_action.trim() || null,
      next_action_date: form.next_action_date || null,
      notes: form.notes.trim() || null,
    })
  }

  return (
    <div style={{ marginTop: 12, paddingLeft: 26 }}>
      <div className="flex gap-2 wrap mb-2">
        <input value={form.contact} onChange={e => set('contact', e.target.value)} placeholder="Who" style={{ flex: 1, minWidth: 140, fontSize: 12 }} />
        <input value={form.channel} onChange={e => set('channel', e.target.value)} placeholder="Came from" style={{ flex: 1, minWidth: 140, fontSize: 12 }} />
        <input type="number" value={form.value} onChange={e => set('value', e.target.value)} placeholder="Value £" style={{ width: 100, fontSize: 12 }} />
      </div>
      <div className="flex gap-2 wrap mb-2">
        <input value={form.next_action} onChange={e => set('next_action', e.target.value)} placeholder="Next step" style={{ flex: 1, minWidth: 180, fontSize: 12 }} />
        <input type="date" value={form.next_action_date} onChange={e => set('next_action_date', e.target.value)} style={{ width: 'auto', fontSize: 12 }} />
      </div>
      <textarea value={form.notes} onChange={e => set('notes', e.target.value)} placeholder="Notes: what they asked for, rate quoted, how it went…" style={{ minHeight: 60, fontSize: 12, marginBottom: 8 }} />
      <div className="flex justify-end">
        <button className="btn btn-sm btn-creative" style={{ color: '#fff' }} onClick={save}>Save</button>
      </div>
    </div>
  )
}
