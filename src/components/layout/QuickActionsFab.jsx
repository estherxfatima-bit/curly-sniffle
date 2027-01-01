import { useState, useRef, useEffect } from 'react'
import { format, startOfWeek } from 'date-fns'
import { Feather, MessageCircle, Sparkles, ListTodo, X, Plus } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { useBusinessSpaces } from '../../hooks/useBusinessSpaces'
import { sendNudge } from '../../lib/alerts'
import { addTodos, fromTitle } from '../../lib/todos'
import { sayTime } from '../../lib/when'
import { addTasks } from '../../lib/weekly'

const DIAL = [
  { id: 'capture', label: 'Quick capture', Icon: Feather, color: 'var(--wellness)' },
  { id: 'task', label: 'Add a task', Icon: ListTodo, color: 'var(--personal)' },
  { id: 'message', label: 'Message a partner', Icon: MessageCircle, color: 'var(--career)' },
  { id: 'ai', label: 'Ask AI', Icon: Sparkles, color: 'var(--career)' },
]

// One floating button for the three quick actions that used to be separate
// FABs — expands into a small dial instead of three circles competing for
// the same corner of the screen.
export default function QuickActionsFab({ isMobile, onToggleAI, dot }) {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(null) // 'capture' | 'message' | null
  const ref = useRef(null)

  useEffect(() => {
    function onKeyDown(e) { if (e.key === 'Escape') { setOpen(false); setActive(null) } }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    function onDocClick(e) { if (ref.current && !ref.current.contains(e.target)) { setOpen(false); setActive(null) } }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  function pick(id) {
    if (id === 'ai') { onToggleAI(); setOpen(false); return }
    setActive(id)
  }

  const bottom = isMobile ? 76 : 28

  return (
    <div ref={ref} className="float-btn" style={{ position: 'fixed', bottom, right: 24, zIndex: 190, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 10 }}>
      {active === 'capture' && <CapturePanel onClose={() => setActive(null)} />}
      {active === 'task' && <AddTaskPanel userId={user.id} onClose={() => setActive(null)} />}
      {active === 'message' && <MessagePanel userId={user.id} onClose={() => setActive(null)} />}

      {open && !active && DIAL.map(({ id, label, Icon, color }) => (
        <button
          key={id}
          onClick={() => pick(id)}
          className="scale-in"
          style={{
            height: 44, borderRadius: 22, background: color, color: '#fff', padding: '0 18px 0 16px',
            display: 'flex', alignItems: 'center', gap: 10, boxShadow: '0 4px 12px rgba(0,0,0,0.18)',
            whiteSpace: 'nowrap', fontSize: 14, fontWeight: 500,
          }}
        >
          <Icon size={17} />
          <span>{label}</span>
          {id === 'ai' && dot > 0 && <span style={{ minWidth: 20, padding: '1px 6px', borderRadius: 99, background: '#fffaf0', color: '#22140c', fontSize: 13, fontWeight: 700 }}>{dot}</span>}
        </button>
      ))}

      <button
        onClick={() => { setOpen(v => !v); setActive(null) }}
        title={dot > 0 ? `Quick actions, with ${dot} to check in Ask AI` : 'Quick actions'}
        style={{
          width: 48, height: 48, borderRadius: '50%',
          background: 'var(--career)', color: '#fff', padding: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 4px 16px rgba(0,0,0,0.2)',
          transition: 'transform 0.15s',
          transform: open || active ? 'rotate(45deg) scale(0.9)' : 'scale(1)',
        }}
      >
        {open || active ? <X size={20} /> : <Plus size={20} />}
        {!open && !active && dot > 0 && <span aria-hidden="true" style={{ position: 'absolute', right: 1, bottom: 35, width: 13, height: 13, borderRadius: '50%', background: '#b0391f', border: '2px solid var(--bg)' }} />}
      </button>
    </div>
  )
}

function Popover({ title, onClose, children }) {
  return (
    <div className="card scale-in" style={{ width: 280, boxShadow: 'var(--shadow-lg)' }}>
      <div className="flex items-center justify-between" style={{ marginBottom: 8 }}>
        <h3 style={{ fontSize: '0.85rem' }}>{title}</h3>
        <button className="btn-icon" style={{ padding: 2 }} onClick={onClose}><X size={14} /></button>
      </div>
      {children}
    </div>
  )
}

// Saves into the same idea_parking_lot table Brain dump reads from.
function CapturePanel({ onClose }) {
  const { user } = useAuth()
  const [text, setText] = useState('')
  const [saved, setSaved] = useState(false)
  const inputRef = useRef(null)
  useEffect(() => { setTimeout(() => inputRef.current?.focus(), 50) }, [])

  async function save() {
    const t = text.trim()
    if (!t || !user) return
    await supabase.from('idea_parking_lot').insert({ user_id: user.id, text: t, acted_on: false })
    setText('')
    setSaved(true)
    setTimeout(() => setSaved(false), 1400)
    inputRef.current?.focus()
  }

  return (
    <Popover title="Quick capture" onClose={onClose}>
      <p style={{ fontSize: 11, color: 'var(--text-3)', marginBottom: 8 }}>Don't lose this thought — it'll wait for you in Brain dump.</p>
      <textarea
        ref={inputRef} value={text} onChange={e => setText(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); save() } }}
        placeholder="Type it and let it go…" rows={2}
        style={{ width: '100%', fontSize: 13, resize: 'vertical', marginBottom: 8 }}
      />
      <div className="flex items-center justify-between">
        <span style={{ fontSize: 11, color: saved ? 'var(--wellness)' : 'var(--text-3)' }}>{saved ? '✓ Saved' : 'Enter to save'}</span>
        <button className="btn btn-sm btn-wellness" style={{ color: '#fff' }} onClick={save} disabled={!text.trim()}>Capture</button>
      </div>
    </Popover>
  )
}

const TASK_WHERE = [
  ['today', "Today's to-do list"],
  ['week', "This week's list"],
  ['business', 'A business task'],
]

// Lands directly in daily_todos, weekly_tasks or business_items — whichever
// list it's for — without leaving the page to open it.
function AddTaskPanel({ userId, onClose }) {
  const { spaces } = useBusinessSpaces()
  const [where, setWhere] = useState('today')
  const [text, setText] = useState('')
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [pickedSpace, setPickedSpace] = useState('')
  const [pickedArea, setPickedArea] = useState('')
  const [pickedOwner, setPickedOwner] = useState(''), [went, setWent] = useState('')
  const [areasBySpace, setAreasBySpace] = useState({}) // space id -> rows, once fetched
  const inputRef = useRef(null)
  useEffect(() => { setTimeout(() => inputRef.current?.focus(), 50) }, [])

  const spaceId = pickedSpace && spaces.some(s => s.id === pickedSpace) ? pickedSpace : (spaces[0]?.id || '')
  const areaList = areasBySpace[spaceId] // undefined = not fetched yet
  const areaId = areaList?.some(a => a.id === pickedArea) ? pickedArea : (areaList?.[0]?.id || '')
  const members = spaces.find(s => s.id === spaceId)?.members || []
  const ownerId = pickedOwner && members.some(m => m.user_id === pickedOwner) ? pickedOwner : userId

  useEffect(() => {
    if (where !== 'business' || !spaceId || areasBySpace[spaceId]) return
    let here = true
    supabase.from('business_areas').select('id, name').eq('space_id', spaceId).order('sort_order').then(({ data }) => {
      if (here) setAreasBySpace(prev => ({ ...prev, [spaceId]: data || [] }))
    })
    return () => { here = false }
  }, [where, spaceId, areasBySpace])

  const businessReady = spaceId && areaId

  async function save() {
    const t = text.trim()
    if (!t || busy) return
    setBusy(true); setProblem('')
    try {
      if (where === 'today') { const w = fromTitle(t, format(new Date(), 'yyyy-MM-dd')); await addTodos(userId, w.date, [w.row]); setWent(w.when ? `${w.date === format(new Date(), 'yyyy-MM-dd') ? 'Today' : format(new Date(`${w.date}T12:00`), 'EEE d MMM')} at ${sayTime(w.when.time)}, with a reminder` : ''); window.dispatchEvent(new CustomEvent('todos:refresh')) }
      else if (where === 'week') await addTasks(userId, format(startOfWeek(new Date(), { weekStartsOn: 1 }), 'yyyy-MM-dd'), [{ specific_task: t }])
      else {
        if (!businessReady) throw new Error('Pick a business and a section first.')
        const { error } = await supabase.from('business_items').insert({ space_id: spaceId, area_id: areaId, kind: 'task', title: t, created_by: userId, owner_id: ownerId })
        if (error) throw error
      }
      setText('')
      setSaved(true)
      setTimeout(() => { setSaved(false); setWent('') }, 3500)
      inputRef.current?.focus()
    } catch (e) { setProblem(e.message || "That didn't save. Try again.") }
    setBusy(false)
  }

  return (
    <Popover title="Add a task" onClose={onClose}>
      <div className="flex items-center gap-2 wrap" style={{ marginBottom: 8 }}>
        {TASK_WHERE.map(([id, label]) => (
          <button key={id} type="button" className={`btn btn-xs ${where === id ? 'btn-personal' : 'btn-ghost'}`} style={where === id ? { color: '#fff' } : {}} onClick={() => setWhere(id)}>{label}</button>
        ))}
      </div>
      {where === 'business' && (
        spaces.length === 0 ? <p style={{ fontSize: 12, color: 'var(--text-3)', marginBottom: 8 }}>You don't have a business space yet — set one up on the Business page.</p> : (
          <div className="flex items-center gap-2" style={{ marginBottom: 8 }}>
            {spaces.length > 1 && (
              <select aria-label="Which business" value={spaceId} onChange={e => setPickedSpace(e.target.value)} style={{ fontSize: 12, flex: 1 }}>
                {spaces.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            )}
            {areaList === undefined ? <span style={{ fontSize: 12, color: 'var(--text-3)' }}>Loading sections…</span>
              : areaList.length === 0 ? <span style={{ fontSize: 12, color: 'var(--text-3)' }}>No sections set up yet</span>
              : <select aria-label="Which section" value={areaId} onChange={e => setPickedArea(e.target.value)} style={{ fontSize: 12, flex: 1 }}>
                {areaList.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>}
          </div>
        )
      )}
      {where === 'business' && spaces.length > 0 && members.length > 1 && (
        <select aria-label="Assign to" value={ownerId} onChange={e => setPickedOwner(e.target.value)} style={{ width: '100%', fontSize: 12, marginBottom: 8 }}>
          <option value={userId}>Me</option>
          {members.filter(m => m.user_id !== userId).map(m => <option key={m.user_id} value={m.user_id}>{m.display_name}</option>)}
        </select>
      )}
      <textarea
        ref={inputRef} value={text} onChange={e => setText(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); save() } }}
        placeholder="What needs doing?" rows={2}
        style={{ width: '100%', fontSize: 13, resize: 'vertical', marginBottom: 8 }}
      />
      {problem && <p role="alert" style={{ fontSize: 11, color: 'var(--danger)', marginBottom: 6 }}>{problem}</p>}
      <div className="flex items-center justify-between">
        <span style={{ fontSize: 11, color: saved ? 'var(--wellness)' : 'var(--text-3)' }}>{saved ? `✓ Added${went ? `. ${went}` : ''}` : 'Enter to add'}</span>
        <button className="btn btn-sm btn-personal" style={{ color: '#fff' }} onClick={save} disabled={busy || !text.trim() || (where === 'business' && (spaces.length === 0 || !businessReady))}>Add</button>
      </div>
    </Popover>
  )
}

// Same send path as replying to a nudge, reachable without going to Partners.
function MessagePanel({ userId, onClose }) {
  const [partners, setPartners] = useState(null)
  const [to, setTo] = useState('')
  const [text, setText] = useState('')
  const [sent, setSent] = useState(false)
  const [problem, setProblem] = useState('')

  useEffect(() => {
    (async () => {
      const { data } = await supabase.from('accountability_partners').select('partner_id').eq('user_id', userId).eq('status', 'accepted')
      const ids = [...new Set((data || []).map(p => p.partner_id))]
      const { data: people } = ids.length ? await supabase.from('profiles').select('id, display_name, email').in('id', ids) : { data: [] }
      const found = ids.map(id => people?.find(p => p.id === id) || { id })
      setPartners(found)
      setTo(found[0]?.id || '')
    })()
  }, [userId])

  async function send() {
    if (!text.trim() || !to) return
    try {
      await sendNudge({ from: userId, to, message: text.trim(), link: `/partners/${userId}`, plain: true })
      setText('')
      setSent(true)
      setTimeout(() => setSent(false), 1400)
    } catch (e) { setProblem(e.message) }
  }

  return (
    <Popover title="Message a partner" onClose={onClose}>
      {partners === null && <p style={{ fontSize: 13, color: 'var(--text-3)' }}>Loading…</p>}
      {partners?.length === 0 && <p style={{ fontSize: 13, color: 'var(--text-3)' }}>You don't have a partner yet — add one on the Partners page.</p>}
      {partners?.length > 0 && (
        <>
          {partners.length > 1 && (
            <select aria-label="Message who" value={to} onChange={e => setTo(e.target.value)} style={{ width: '100%', fontSize: 13, marginBottom: 8 }}>
              {partners.map(p => <option key={p.id} value={p.id}>{p.display_name || p.email?.split('@')[0] || 'Your partner'}</option>)}
            </select>
          )}
          <textarea
            value={text} onChange={e => setText(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }}
            placeholder="Write a message…" rows={2}
            style={{ width: '100%', fontSize: 13, resize: 'vertical', marginBottom: 8 }}
          />
          {problem && <p role="alert" style={{ fontSize: 11, color: 'var(--danger)', marginBottom: 6 }}>{problem}</p>}
          <div className="flex items-center justify-between">
            <span style={{ fontSize: 11, color: sent ? 'var(--wellness)' : 'var(--text-3)' }}>{sent ? '✓ Sent' : 'Enter to send'}</span>
            <button className="btn btn-sm btn-career" style={{ color: '#fff' }} onClick={send} disabled={!text.trim()}>Send</button>
          </div>
        </>
      )}
    </Popover>
  )
}
