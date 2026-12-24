import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { Plus, Pencil } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { areaStyle, isFlat, lastWeeks, outcomeWeeks, sourceMetrics } from '../../lib/business'

const WEEKS = 8

// A few results per area, week by week. Counts come from a linked sheet where
// there is one, so nobody types the same number twice.
export default function OutcomesPanel({ area, spaceId, outcomes, weeks, sources, onChanged }) {
  const [editing, setEditing] = useState(null)
  const [error, setError] = useState('')
  const { color } = areaStyle(area)
  const range = lastWeeks(WEEKS)
  const run = async q => { const { error: err } = await q; setError(err ? `Couldn't save: ${err.message}` : ''); if (!err) { setEditing(null); await onChanged() } }

  return (
    <section className="card" aria-label="Results">
      <div className="flex items-center justify-between mb-2"><h3>Results, week by week</h3><button className="btn btn-sm btn-ghost" onClick={() => setEditing({})}><Plus size={13} /> Add</button></div>
      {outcomes.length === 0 && !editing && <p style={{ fontSize: 13, fontStyle: 'italic' }}>Track two or three things that show this is moving, such as jobs booked or leads contacted.</p>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: '18px 32px' }}>
        {outcomes.map(o => {
          const rows = outcomeWeeks(o, weeks, sources), values = range.map(w => rows.find(r => r.week === w)?.value ?? null)
          const max = Math.max(1, Number(o.target) || 0, ...values), last = rows.at(-1)
          return (
            <div key={o.id}>
              <div className="flex items-center gap-1"><strong style={{ flex: 1, fontSize: 13, color: 'var(--text)' }}>{o.name}</strong><button className="btn-icon" aria-label={`Edit ${o.name}`} onClick={() => setEditing(o)}><Pencil size={11} /></button></div>
              <div role="img" aria-label={`${o.name}: ${range.map((w, i) => `${format(parseISO(w), 'd MMM')} ${values[i] ?? 'nothing recorded'}`).join(', ')}`} style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 54, borderBottom: '1px solid var(--border-light)' }}>
                {values.map((v, i) => <div key={range[i]} title={`Week of ${format(parseISO(range[i]), 'd MMM')}: ${v ?? 'nothing recorded'}`} style={{ flex: 1, height: v == null ? 0 : Math.max(2, (v / max) * 100) + '%', background: color, borderRadius: '3px 3px 0 0' }} />)}
              </div>
              <p style={{ fontSize: 12, marginTop: 5 }}>{last ? `${last.value.toLocaleString('en-GB')} in the week of ${format(parseISO(last.week), 'd MMM')}` : 'Nothing recorded yet'}{o.target != null && `, aiming for ${Number(o.target).toLocaleString('en-GB')}`}{o.source_id && ' · from the sheet'}</p>
              {isFlat(rows) && <p style={{ fontSize: 12, color: 'var(--warning)' }}>No change for three weeks. Worth a look at what's in the way.</p>}
              {!o.source_id && <WeekForm key={rows.length} range={range} rows={rows} onSave={(week_start, value) => run(supabase.from('business_outcome_weeks').upsert({ space_id: spaceId, outcome_id: o.id, week_start, value }, { onConflict: 'outcome_id,week_start' }))} />}
            </div>
          )
        })}
      </div>
      {editing && <OutcomeForm key={editing.id || 'new'} outcome={editing} sources={sources} onClose={() => setEditing(null)}
        onDelete={() => confirm(`Delete ${editing.name} and its weekly figures?`) && run(supabase.from('business_outcomes').delete().eq('id', editing.id))}
        onSave={v => run(editing.id ? supabase.from('business_outcomes').update(v).eq('id', editing.id) : supabase.from('business_outcomes').insert({ ...v, space_id: spaceId, area_id: area.id, sort_order: outcomes.length }))} />}
      {error && <p role="alert" style={{ color: 'var(--danger)', fontSize: 13, marginTop: 8 }}>{error}</p>}
    </section>
  )
}

function WeekForm({ range, rows, onSave }) {
  const [week, setWeek] = useState(range.at(-1))
  const [value, setValue] = useState('')
  return (
    <form className="flex gap-1" style={{ marginTop: 6 }} onSubmit={e => { e.preventDefault(); if (value !== '') onSave(week, Number(value)) }}>
      <select value={week} onChange={e => setWeek(e.target.value)} aria-label="Week" style={{ fontSize: 12, padding: '4px 6px' }}>{[...range].reverse().map(w => <option key={w} value={w}>Week of {format(parseISO(w), 'd MMM')}{rows.some(r => r.week === w) ? ' ✓' : ''}</option>)}</select>
      <input type="number" step="0.01" min="0" value={value} onChange={e => setValue(e.target.value)} aria-label="Number" placeholder="0" style={{ width: 76, fontSize: 12, padding: '4px 6px' }} />
      <button className="btn btn-xs btn-ghost" type="submit">Save</button>
    </form>
  )
}

function OutcomeForm({ outcome, sources, onSave, onDelete, onClose }) {
  const [form, setForm] = useState({ name: outcome.name || '', target: outcome.target ?? '', from: outcome.source_id ? `${outcome.source_id}|${outcome.source_metric}` : '' })
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  return (
    <form style={{ marginTop: 16, borderTop: '1px solid var(--border)', paddingTop: 14 }} onSubmit={e => {
      e.preventDefault()
      const cut = form.from.indexOf('|')
      if (form.name.trim()) onSave({ name: form.name.trim(), target: form.target === '' ? null : Number(form.target), source_id: cut > 0 ? form.from.slice(0, cut) : null, source_metric: cut > 0 ? form.from.slice(cut + 1) : null })
    }}>
      <div className="business-fields">
        <div className="form-group"><label htmlFor="oc-name">What are you counting</label><input id="oc-name" maxLength={60} value={form.name} onChange={e => set('name', e.target.value)} placeholder="Jobs booked" /></div>
        <div className="form-group"><label htmlFor="oc-target">Aim per week (optional)</label><input id="oc-target" type="number" min="0" step="0.01" value={form.target} onChange={e => set('target', e.target.value)} /></div>
        <div className="form-group"><label htmlFor="oc-from">Where it comes from</label><select id="oc-from" value={form.from} onChange={e => set('from', e.target.value)}><option value="">We type it in</option>
          {sources.flatMap(s => sourceMetrics(s).filter(([id]) => id.startsWith('week:')).map(([id, label]) => <option key={s.id + id} value={`${s.id}|${id}`}>{s.name}: {label.replace(' (weekly)', '')}</option>))}</select></div>
      </div>
      <div className="flex gap-2"><button className="btn btn-sm btn-business" type="submit">Save</button><button className="btn btn-sm btn-ghost" type="button" onClick={onClose}>Cancel</button>{outcome.id && <button className="btn btn-sm btn-ghost" type="button" onClick={onDelete}>Delete</button>}</div>
    </form>
  )
}
