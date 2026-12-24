import { useState } from 'react'
import { Link } from 'react-router-dom'
import { formatDistanceToNow, parseISO, format } from 'date-fns'
import { RefreshCw, ExternalLink } from 'lucide-react'
import { syncSource } from '../../lib/businessSync'
import { useAuth } from '../../hooks/useAuth'

// A read-only summary of a linked Google Sheet. The sheet stays the only place it's edited.
export default function SourcePanel({ source, docId, onChanged, compact }) {
  const { session } = useAuth()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(null)
  const s = source.summary
  async function sync() {
    setBusy(true)
    const out = await syncSource(source.id)
    setProblem(out.error ? out : null)
    setBusy(false)
    await onChanged()
  }
  const lists = (s?.tabs || []).filter(t => t.kind === 'list'), weekly = (s?.tabs || []).filter(t => t.kind === 'weekly'), unread = (s?.tabs || []).filter(t => t.kind === 'unread')
  const attention = lists.flatMap(t => t.attention.map(a => ({ ...a, tab: t.name })))
  const started = lists.filter(t => t.contacted > 0), notStarted = lists.filter(t => !t.contacted)
  const noOwner = lists.length > 0 && lists.every(t => t.missing.includes('Owner'))
  const error = problem?.error || source.last_error

  return (
    <section className="card" aria-label={source.name}>
      <div className="flex items-center gap-2 wrap">
        <h3 style={{ marginRight: 'auto' }}>{source.name}</h3>
        <button className="btn btn-sm btn-ghost" onClick={sync} disabled={busy}><RefreshCw size={13} /> {busy ? 'Reading…' : 'Refresh'}</button>
        {docId && compact ? <Link to={`/business/${source.area_id}/docs?id=${docId}`} className="btn btn-sm btn-ghost" style={{ textDecoration: 'none' }}>Open sheet</Link>
          : <a href={source.url} target="_blank" rel="noreferrer" className="btn btn-sm btn-ghost" style={{ textDecoration: 'none' }}><ExternalLink size={13} /> Edit in Google</a>}
      </div>
      <p style={{ fontSize: 12, marginTop: 4 }}>{source.last_synced_at ? <span title={format(parseISO(source.last_synced_at), 'd MMM yyyy, HH:mm')}>Last read {formatDistanceToNow(parseISO(source.last_synced_at), { addSuffix: true })}. </span> : 'Not read yet. '}Edit it in the sheet, not here.</p>
      {error && (
        <div role="alert" style={{ fontSize: 13, color: 'var(--danger)', marginTop: 8 }}>
          {error}{s && ' These are the last figures we could read.'}{' '}
          {problem?.needsGoogle && <a href={`/api/auth/google/start?sheets=1&token=${encodeURIComponent(session?.access_token || '')}`} style={{ color: 'var(--business)', fontWeight: 600 }}>Turn on Google Sheets</a>}
        </div>
      )}
      {s && <>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: '14px 28px', marginTop: 16 }}>
          {started.map(t => (
            <div key={t.name}>
              <div className="flex justify-between" style={{ fontSize: 13, color: 'var(--text)' }}><span>{t.name}</span><span>{t.contacted} of {t.total}</span></div>
              <div style={{ height: 6, borderRadius: 3, background: 'var(--bg-3)', margin: '5px 0' }}><div style={{ height: '100%', borderRadius: 3, width: `${(t.contacted / t.total) * 100}%`, background: 'var(--finance)' }} /></div>
              <small style={{ color: 'var(--text-3)' }}>contacted{t.counts.Bounced ? `, ${t.counts.Bounced} bounced` : ''}</small>
            </div>
          ))}
        </div>
        {attention.length > 0 && <div style={{ marginTop: 16 }}><h4>Marked as replied</h4>{attention.map((a, i) => <p key={i} style={{ fontSize: 13, padding: '5px 0' }}><strong style={{ color: 'var(--text)' }}>{a.name}</strong>{a.next && `: ${a.next}`}</p>)}</div>}
        <details className="business-details" style={{ marginTop: 12 }}>
          <summary>What this reads</summary>
          <div style={{ fontSize: 13, display: 'grid', gap: 5, marginTop: 6 }}>
            {weekly.map(t => <p key={t.name}>{t.name}: {t.weeks.length} weeks, up to the week of {t.weeks.length ? format(parseISO(t.weeks.at(-1).week), 'd MMM') : '–'}.{t.skipped > 0 && ` ${t.skipped} rows had no date it could read.`}</p>)}
            {notStarted.length > 0 && <p>Nothing contacted yet: {notStarted.map(t => `${t.name} (${t.total})`).join(', ')}.</p>}
            {unread.map(t => <p key={t.name}>Not read: {t.name}. {t.reason}.</p>)}
            {noOwner && <p>No tab has an “Owner” column. Add one to show who has the next step.</p>}
          </div>
        </details>
      </>}
    </section>
  )
}
