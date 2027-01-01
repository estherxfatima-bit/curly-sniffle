import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { VARIABLE_CATS } from '../../lib/financeUtils'
import { catOf, exact } from '../../lib/money'
import { useSave } from '../../hooks/useSave'
import { Form } from './bits'

const SPEND = [
  { key: 'name', label: 'What, or what it’s for', need: true }, { key: 'amount', label: 'How much', type: 'money', need: true }, { key: 'category', label: 'Category', type: 'select', options: VARIABLE_CATS }, { key: 'date', label: 'When', type: 'date', need: true },
  { key: 'pot', label: 'Went into a pot', hint: 'Its name, like HyperJar. Leave empty if you just spent it.' },
  { key: 'is_one_off', label: 'A one-off, not part of my usual spending', type: 'check' }, { key: 'is_transfer', label: 'Moving my own money, so don’t count it', type: 'check' },
]
const penny = n => Math.round(n * 100) / 100

// Gives some of an expense to other categories. The first one keeps the rest, so
// there's never a total to match.
function Split({ v, money, onDone }) {
  const mine = catOf(v), next = used => VARIABLE_CATS.find(c => c !== mine && !used.includes(c))
  const [by, setBy] = useState('amount'), [parts, setParts] = useState([{ category: next([]) === 'Groceries' ? 'Household' : next([]), n: '' }]), { busy, note, run } = useSave()
  const total = Number(v.amount), worth = p => penny(by === 'percent' ? (total * (Number(p.n) || 0)) / 100 : Number(p.n) || 0), rest = penny(total - parts.reduce((s, p) => s + worth(p), 0)), ok = parts.every(p => worth(p) > 0) && rest > 0
  const edit = (i, patch) => setParts(l => l.map((p, j) => (j === i ? { ...p, ...patch } : p)))
  const save = () => run(async () => {
    const group = v.split_group_id || crypto.randomUUID(), made = []
    try {
      for (const p of parts) made.push(await money.add('variable_expenses', { name: v.name, amount: worth(p), category: p.category, date: v.date, pot: v.pot || null, is_one_off: !!v.is_one_off, is_transfer: !!v.is_transfer, account_label: v.account_label || null, import_id: v.import_id || null, split_group_id: group }))
      await money.change('variable_expenses', v.id, { amount: rest, split_group_id: group })
    } catch (e) { await Promise.all(made.map(m => money.remove('variable_expenses', m.id).catch(() => {}))); throw e } // all of it or none
    onDone()
  })
  return (
    <div className="mo-split-it">
      <h3>Split {v.name}, {exact(total)}</h3>
      <div className="mo-by" role="group" aria-label="Split by">{[['amount', 'By £'], ['percent', 'By %']].map(([id, name]) => <button key={id} type="button" aria-pressed={by === id} onClick={() => { setBy(id); setParts(l => l.map(p => ({ ...p, n: '' }))) }}>{name}</button>)}</div>
      {parts.map((p, i) => <p key={i}><select aria-label="Category" value={p.category} onChange={e => edit(i, { category: e.target.value })}>{VARIABLE_CATS.filter(c => c !== mine).map(c => <option key={c}>{c}</option>)}</select><span>{by === 'amount' && '£'}<input aria-label={by === 'amount' ? 'Amount' : 'Percent'} inputMode="decimal" value={p.n} onChange={e => edit(i, { n: e.target.value.replace(/[^\d.]/g, '').slice(0, 7) })} />{by === 'percent' && '%'}</span>{by === 'percent' && worth(p) > 0 && <small>{exact(worth(p))}</small>}{parts.length > 1 && <button type="button" className="wk-link" onClick={() => setParts(l => l.filter((_, j) => j !== i))}>Remove</button>}</p>)}
      <p className={rest > 0 ? 'wk-quiet' : 'mo-danger'} aria-live="polite">{rest > 0 ? `${mine} keeps ${exact(rest)}${by === 'percent' ? `, ${Math.round((rest / total) * 100)}%` : ''}.` : `That’s all of the ${exact(total)}. Leave some for ${mine}, or change its category instead.`}</p>
      {note}
      <footer><button type="button" className="btn btn-career" disabled={busy || !ok} onClick={save}>Split it</button><button type="button" className="wk-link" onClick={() => setParts(l => [...l, { category: next(l.map(p => p.category)) || 'Other', n: '' }])}>Add another category</button><button type="button" className="wk-link" onClick={onDone}>Cancel</button></footer>
    </div>
  )
}

// Was this counted in full, but really someone's paying some of it back? Can be
// set up front on import, or turned on (or off) any time after, from here.
function ShareEdit({ v, money, onDone }) {
  const full = v.is_shared ? Number(v.shared_total_amount) : Number(v.amount)
  const [mode, setMode] = useState('people'), [people, setPeople] = useState(2), [pct, setPct] = useState(v.is_shared ? Math.round((Number(v.amount) / full) * 10000) / 100 : 50), [shareAmount, setShareAmount] = useState('')
  const [text, setText] = useState(v.shared_note || ''), { busy, note, run } = useSave()
  const share = penny(mode === 'people' ? full / people : mode === 'amount' ? Math.min(full, Math.max(0, parseFloat(shareAmount) || 0)) : (full * pct) / 100)
  const save = () => run(async () => { await money.change('variable_expenses', v.id, { amount: share, is_shared: true, shared_total_amount: full, shared_note: text || null }); onDone() })
  const stop = () => run(async () => { await money.change('variable_expenses', v.id, { amount: full, is_shared: false, shared_total_amount: null, shared_note: null }); onDone() })
  return (
    <div className="mo-split-it">
      <h3>Share {v.name}, {exact(full)}</h3>
      <input placeholder="Note (e.g. split with housemate)" value={text} onChange={e => setText(e.target.value)} />
      <div className="mo-by" role="group" aria-label="How to work out your share">{[['people', 'Split evenly'], ['amount', 'Enter my share'], ['percent', 'Enter a %']].map(([id, name]) => <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)}>{name}</button>)}</div>
      {mode === 'people' && <label className="flex items-center gap-2">Split between <input type="number" min={2} max={20} value={people} onChange={e => setPeople(Math.min(20, Math.max(2, Number(e.target.value) || 2)))} style={{ width: 55 }} /> people, including you</label>}
      {mode === 'amount' && <label className="flex items-center gap-2">Your share is £<input type="text" inputMode="decimal" value={shareAmount} placeholder={(full / 2).toFixed(2)} onChange={e => setShareAmount(e.target.value)} style={{ width: 70 }} /> of {exact(full)}</label>}
      {mode === 'percent' && <label className="flex items-center gap-2">Your share <input type="number" min={1} max={100} value={pct} onChange={e => setPct(Math.min(100, Math.max(1, Number(e.target.value) || 0)))} style={{ width: 60 }} />%</label>}
      <p className="wk-quiet">You pay {exact(share)} of {exact(full)}.</p>
      {note}
      <footer><button type="button" className="btn btn-career" disabled={busy} onClick={save}>Save</button>{v.is_shared && <button type="button" className="wk-link" disabled={busy} onClick={stop}>Stop sharing</button>}<button type="button" className="wk-link" onClick={onDone}>Cancel</button></footer>
    </div>
  )
}

// One expense, open: change it, split it, share it, or put it back together.
export function Spend({ v, all, money, onClose }) {
  const [splitting, setSplitting] = useState(false), [sharing, setSharing] = useState(false), { busy, note, run } = useSave(), others = v.split_group_id ? all.filter(x => x.split_group_id === v.split_group_id && x.id !== v.id) : []
  const join = () => run(async () => { await money.change('variable_expenses', v.id, { amount: penny(Number(v.amount) + others.reduce((s, x) => s + Number(x.amount), 0)), split_group_id: null }); for (const x of others) await money.remove('variable_expenses', x.id); onClose() })
  if (splitting) return <Split v={v} money={money} onDone={onClose} />
  if (sharing) return <ShareEdit v={v} money={money} onDone={onClose} />
  return <Form fields={SPEND} start={{ ...v, category: catOf(v) }} onSave={row => money.change('variable_expenses', v.id, { ...row, pot: row.pot || null })} onDelete={() => money.remove('variable_expenses', v.id)} onClose={onClose}>
    {others.length > 0 ? <p className="mo-part">Split with {others.map(x => `${catOf(x)} ${exact(x.amount)}`).join(' and ')}. <button type="button" className="wk-link" disabled={busy} onClick={join}>Put it back together</button></p> : <p className="mo-part"><button type="button" className="wk-link" onClick={() => setSplitting(true)}>Split it between categories</button></p>}
    <p className="mo-part">{v.is_shared ? `Shared${v.shared_note ? `, ${v.shared_note}` : ''} — you pay ${exact(v.amount)} of ${exact(v.shared_total_amount)}.` : ''} <button type="button" className="wk-link" onClick={() => setSharing(true)}>{v.is_shared ? 'Change share' : 'Shared, or someone’s paying me back'}</button></p>{note}
  </Form>
}

export function Items({ items, all, money, dates }) {
  const [open, setOpen] = useState(null)
  return items.map(v => open === v.id ? <Spend key={v.id} v={v} all={all || items} money={money} onClose={() => setOpen(null)} />
    : <button type="button" className="mo-item" key={v.id} onClick={() => setOpen(v.id)}><span>{v.name}{(dates || v.pot) && <small>{[dates && format(parseISO(v.date), 'EEE d MMM'), v.pot && `in ${v.pot}`].filter(Boolean).join(', ')}</small>}</span><b>{exact(v.amount)}</b></button>)
}
