import { PAGES } from '../../lib/pages'
import { useHiddenPages } from '../../hooks/useHiddenPages'
import { useSave } from '../../hooks/useSave'

// Take pages you don't use out of your own menu.
export default function MenuPages() {
  const { hidden, ready, setHidden } = useHiddenPages(), { busy, note, run } = useSave()
  return (
    <div className="card mb-4" id="pages">
      <h3 style={{ fontSize: '0.9rem', marginBottom: 8 }}>Pages in your menu</h3>
      <p style={{ fontSize: 14, color: 'var(--text-2)', marginBottom: 12 }}>Switch off any you don’t use. Nothing on them is deleted, links to them still work, and nobody else’s menu changes.</p>
      {note}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: '0 28px' }}>
        {PAGES.filter(p => !p.keep).map(({ to, label, icon: Icon }) => (
          <label key={to} style={{ display: 'flex', alignItems: 'center', gap: 10, minHeight: 46, margin: 0, borderTop: '1px solid var(--border)', fontSize: 15, fontWeight: 500, letterSpacing: 0, textTransform: 'none', color: 'var(--text)', cursor: 'pointer' }}>
            <Icon size={17} aria-hidden="true" /><span style={{ flex: 1 }}>{label}</span>
            <input type="checkbox" role="switch" checked={!hidden.includes(to)} disabled={busy || !ready} onChange={e => { const off = !e.target.checked; run(() => setHidden(to, off)) }} style={{ width: 20, height: 20, flex: 'none', accentColor: 'var(--career)' }} />
          </label>
        ))}
      </div>
    </div>
  )
}
