import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { BarChart, Bar, Cell, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { areaStyle } from '../../lib/business'

const MONTHS_SHOWN = 12
const gbp = v => v == null ? '–' : `${v < 0 ? '-' : ''}£${Math.abs(Math.round(v)).toLocaleString('en-GB')}`

function Key({ color, faded, children }) {
  return (
    <span className="flex items-center gap-1" style={{ fontSize: 11, color: 'var(--text-2)' }}>
      <span style={{ width: 10, height: 10, borderRadius: 3, background: color, opacity: faded ? 0.4 : 1 }} /> {children}
    </span>
  )
}

function MoneyTooltip({ active, payload, inLabel, outLabel, hasCosts }) {
  if (!active || !payload?.length) return null
  const r = payload[0].payload
  return (
    <div className="card" style={{ padding: '8px 12px', fontSize: 12, color: 'var(--text-2)' }}>
      <p style={{ fontWeight: 600, color: 'var(--text)' }}>{format(parseISO(r.month), 'MMMM yyyy')}{r.booked && ' (booked so far)'}</p>
      <p>{inLabel}: {gbp(r.income)}</p>
      {hasCosts && r.costs != null && <><p>{outLabel}: {gbp(r.costs)}</p><p>Left over: {gbp(r.income - r.costs)}</p></>}
    </div>
  )
}

export default function MoneyPanel({ area, rows, onSave, onDelete, onSource }) {
  const [view, setView] = useState('chart')
  const { color } = areaStyle(area)
  const title = area.money_title || `${area.name}: money in and out`
  const inLabel = 'Money in', outLabel = 'Money out'
  const data = rows.map(r => ({ ...r, income: Number(r.income), costs: r.costs == null ? null : Number(r.costs) }))
    .sort((a, b) => (a.month < b.month ? -1 : 1)).slice(-MONTHS_SHOWN)
  const hasCosts = data.some(r => r.costs != null)
  const hasBooked = data.some(r => r.booked)
  const settled = data.filter(r => !r.booked)
  const latest = settled.at(-1)
  const updated = rows.reduce((m, r) => (r.updated_at > m ? r.updated_at : m), '')

  return (
    <section className="card" aria-label={title}>
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <h3>{title}</h3>
          {latest && (
            <p style={{ fontSize: 13, marginTop: 4 }}>
              {format(parseISO(latest.month), 'MMMM')}: {gbp(latest.income)} {inLabel.toLowerCase()}
              {latest.costs != null && `, ${gbp(latest.costs)} ${outLabel.toLowerCase()}, ${gbp(latest.income - latest.costs)} left over`}
            </p>
          )}
        </div>
        <button className="btn btn-xs btn-ghost" onClick={() => setView(v => v === 'chart' ? 'table' : 'chart')}>
          {view === 'chart' ? 'See and edit figures' : 'Back to chart'}
        </button>
      </div>

      {view === 'table' ? (
        <MonthTable rows={[...data].reverse()} inLabel={inLabel} outLabel={outLabel} onSave={onSave} onDelete={onDelete} />
      ) : data.length === 0 ? (
        <p style={{ fontSize: 13, fontStyle: 'italic', padding: '14px 0' }}>No money recorded yet. Add the first month under “See and edit figures”.</p>
      ) : (
        <>
          <div className="flex items-center gap-3 wrap mb-2">
            {(hasCosts || hasBooked) && <Key color={color}>{inLabel}</Key>}
            {hasCosts && <Key color="var(--text-3)">{outLabel}</Key>}
            {hasBooked && <Key color={color} faded>Booked so far, not final</Key>}
          </div>
          <ResponsiveContainer width="100%" height={210}>
            <BarChart data={data} barGap={2} barCategoryGap="22%" margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="month" tickFormatter={m => format(parseISO(m), 'MMM')} tick={{ fontSize: 11, fill: 'var(--text-3)' }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={v => v >= 1000 ? `£${v / 1000}k` : `£${v}`} tick={{ fontSize: 11, fill: 'var(--text-3)' }} axisLine={false} tickLine={false} width={38} />
              <Tooltip cursor={{ fill: 'var(--bg-2)' }} content={<MoneyTooltip inLabel={inLabel} outLabel={outLabel} hasCosts={hasCosts} />} />
              <Bar dataKey="income" radius={[4, 4, 0, 0]} maxBarSize={26} isAnimationActive={false}>
                {data.map(r => <Cell key={r.month} fill={color} fillOpacity={r.booked ? 0.4 : 1} />)}
              </Bar>
              {hasCosts && <Bar dataKey="costs" fill="var(--text-3)" radius={[4, 4, 0, 0]} maxBarSize={26} isAnimationActive={false} />}
            </BarChart>
          </ResponsiveContainer>
        </>
      )}
      {updated && <p style={{ fontSize: 12, color: 'var(--text-3)', marginTop: 8 }}>From: {area.money_source || 'typed in here'}. Last updated {format(parseISO(updated), 'd MMM yyyy')}.</p>}
      {view === 'table' && <label className="flex items-center gap-2" style={{ fontSize: 12, marginTop: 10 }}>Where these figures come from<input key={area.money_source} defaultValue={area.money_source} placeholder="Monzo statement" style={{ width: 220, padding: '5px 8px', fontSize: 12 }} onBlur={e => e.target.value.trim() !== area.money_source && onSource(e.target.value.trim())} /></label>}
    </section>
  )
}

const BLANK = { month: '', income: '', costs: '', booked: false }

function MonthTable({ rows, inLabel, outLabel, onSave, onDelete }) {
  const [form, setForm] = useState(BLANK)
  const [error, setError] = useState('')
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  async function submit(e) {
    e.preventDefault()
    if (!/^\d{4}-\d{2}$/.test(form.month) || form.income === '') { setError('Add a month and an amount.'); return }
    const ok = await onSave({ month: `${form.month}-01`, income: Number(form.income), costs: form.costs === '' ? null : Number(form.costs), booked: form.booked })
    if (ok) { setForm(BLANK); setError('') } else setError("That didn't save. Try again.")
  }

  return (
    <>
      <div style={{ overflowX: 'auto' }}>
        <table className="data-table">
          <thead><tr><th>Month</th><th>{inLabel}</th><th>{outLabel}</th><th /></tr></thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.id}>
                <td>{format(parseISO(r.month), 'MMM yyyy')}{r.booked && <span style={{ color: 'var(--text-3)', fontSize: 11 }}> not final</span>}</td>
                <td>{gbp(r.income)}</td>
                <td>{gbp(r.costs)}</td>
                <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                  <button className="btn btn-xs btn-ghost" onClick={() => setForm({ month: r.month.slice(0, 7), income: String(r.income), costs: r.costs == null ? '' : String(r.costs), booked: r.booked })}>Edit</button>{' '}
                  <button className="btn btn-xs btn-ghost" onClick={() => onDelete(r)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <form onSubmit={submit} className="flex gap-2 wrap" style={{ marginTop: 14, alignItems: 'center' }}>
        <input type="month" aria-label="Month" value={form.month} onChange={e => set('month', e.target.value)} placeholder="2027-01" style={{ width: 150 }} />
        <input type="number" step="0.01" aria-label={inLabel} value={form.income} onChange={e => set('income', e.target.value)} placeholder={`${inLabel} £`} style={{ width: 120 }} />
        <input type="number" step="0.01" aria-label={outLabel} value={form.costs} onChange={e => set('costs', e.target.value)} placeholder={`${outLabel} £`} style={{ width: 120 }} />
        <label className="flex items-center gap-1" style={{ fontSize: 12 }}><input type="checkbox" checked={form.booked} onChange={e => set('booked', e.target.checked)} /> Not final</label>
        <button type="submit" className="btn btn-sm btn-business">Save month</button>
      </form>
      {error && <p role="alert" style={{ color: 'var(--danger)', fontSize: 12, marginTop: 6 }}>{error}</p>}
    </>
  )
}
