import { useState, useRef, useEffect } from 'react'
import { Feather, X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'

// Global quick-capture: available on every page, not just Brain dump's own
// card, so a stray thought can be parked without losing your place in
// whatever you were doing. Saves into the same idea_parking_lot table
// Brain dump reads from.
export default function QuickCaptureFab({ isMobile }) {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [saved, setSaved] = useState(false)
  const ref = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => {
    if (!open) return
    function onKeyDown(e) { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  useEffect(() => {
    function onDocClick(e) { if (ref.current && !ref.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  useEffect(() => { if (open) setTimeout(() => inputRef.current?.focus(), 50) }, [open])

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
    <div ref={ref} className="float-btn" style={{ position: 'fixed', bottom: isMobile ? 76 : 28, left: 24, zIndex: 190 }}>
      {open && (
        <div className="card scale-in" style={{ position: 'absolute', bottom: '100%', left: 0, width: 280, marginBottom: 12, boxShadow: 'var(--shadow-lg)' }}>
          <div className="flex items-center justify-between" style={{ marginBottom: 8 }}>
            <h3 style={{ fontSize: '0.85rem' }}>Quick capture</h3>
            <button className="btn-icon" style={{ padding: 2 }} onClick={() => setOpen(false)}><X size={14} /></button>
          </div>
          <p style={{ fontSize: 11, color: 'var(--text-3)', marginBottom: 8 }}>
            Don't lose this thought — it'll wait for you in Brain dump.
          </p>
          <textarea
            ref={inputRef}
            value={text}
            onChange={e => setText(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); save() } }}
            placeholder="Type it and let it go…"
            rows={2}
            style={{ width: '100%', fontSize: 13, resize: 'vertical', marginBottom: 8 }}
          />
          <div className="flex items-center justify-between">
            <span style={{ fontSize: 11, color: saved ? 'var(--wellness)' : 'var(--text-3)' }}>
              {saved ? '✓ Saved' : 'Enter to save'}
            </span>
            <button className="btn btn-sm btn-wellness" style={{ color: '#fff' }} onClick={save} disabled={!text.trim()}>
              Capture
            </button>
          </div>
        </div>
      )}
      <button
        onClick={() => setOpen(v => !v)}
        title="Quick capture"
        style={{
          width: 48, height: 48, borderRadius: '50%',
          background: 'var(--wellness)', color: '#fff', padding: 0,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 4px 16px rgba(0,0,0,0.2)',
          transition: 'transform 0.15s',
          transform: open ? 'rotate(45deg) scale(0.9)' : 'scale(1)',
        }}
      >
        {open ? <X size={20} /> : <Feather size={19} />}
      </button>
    </div>
  )
}
