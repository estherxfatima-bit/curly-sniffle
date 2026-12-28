import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { day, exact, interestThisMonth, isPerson, minimumFor, needsRate, openDebts, payOff, perMonth, pounds } from '../../lib/money'
import { useSave } from '../../hooks/useSave'
import { useBringUp } from '../../hooks/useBringUp'
import { Bar, Form } from './bits'
import MakeGoal from './MakeGoal'

const KINDS = ['Credit Card', 'Loan', 'Overdraft', 'A person', 'Other'], person = r => r.category === 'A person'
const DEBT = [
  { key: 'category', label: 'What kind', type: 'select', options: KINDS, start: 'Credit Card' }, { key: 'name', label: 'Name', need: true }, { key: 'current_balance', label: 'Owed now', type: 'money', need: true }, { key: 'original_balance', label: 'Owed at the start', type: 'money', hint: 'So you can see how far you’ve come' },
  { key: 'interest_rate', label: 'Interest rate (APR)', type: 'rate', when: r => !person(r), hint: 'On your statement or in the app. Put 0 if there’s none.' }, { key: 'minimum_payment', label: 'Least you pay each month', type: 'money', when: r => !person(r) }, { key: 'due_day', label: 'Day it’s due', type: 'day', when: r => !person(r) },
  { key: 'target_payoff_date', label: 'Clear it by', type: 'date', hint: 'If you have a date in mind' },
]
const PAY = [{ key: 'amount', label: 'How much', type: 'money', need: true }, { key: 'date', label: 'When', type: 'date', need: true }]
const month = d => format(d, 'MMMM yyyy')
const nth = n => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : { 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th'}`

function Debt({ d, plan, multi, open, setOpen, money, data }) {
  const [mode, setMode] = useState(null), { note, busy, run } = useSave()
  const owe = Number(d.current_balance), start = Math.max(Number(d.original_balance || 0), owe), clear = plan.clear[d.id], cost = interestThisMonth(d), paid = data.debt_repayments.filter(r => r.debt_id === d.id)
  const by = d.target_payoff_date, on = by && !isPerson(d) ? perMonth(owe, by) : null
  const says = isPerson(d) ? [by ? `Pay back by ${format(parseISO(by), 'd MMMM')}, about ${pounds(minimumFor(d))} a month.` : 'No date to pay it back yet.']
    : [d.interest_rate == null ? 'No interest rate added, so its date is a guess.' : Number(d.interest_rate) > 0 ? `${Number(d.interest_rate)}% interest, costing about ${exact(Math.round(cost))} a month.` : 'No interest.', Number(d.minimum_payment) > 0 && `At least ${exact(d.minimum_payment)}${d.due_day ? ` on the ${nth(d.due_day)}` : ' a month'}.`, clear && `Clear by ${month(new Date(new Date().getFullYear(), new Date().getMonth() + clear, 1))}.`]
  const save = row => money.change('debts', d.id, { ...row, original_balance: Math.max(row.original_balance || 0, row.current_balance), ...(person(row) ? { interest_rate: null, minimum_payment: null, due_day: null } : {}), updated_at: new Date().toISOString() }).then(money.snapshot)
  return (
    <article className="mo-debt" id={`mo-${d.id}`}>
      <button type="button" aria-expanded={open} onClick={() => { setOpen(open ? null : d.id); setMode(null) }}><span>{d.name}{multi && plan.first === d.id && <em>Extra goes here first</em>}</span><b>{exact(owe)}</b></button>
      <p className="wk-quiet">{says.filter(Boolean).join(' ')}</p>
      <Bar pct={((start - owe) / start) * 100} colour="var(--mo-fill)" label={`${Math.round(((start - owe) / start) * 100)}% paid off`} />
      {open && <div className="mo-in">
        {mode === 'edit' ? <Form fields={DEBT} start={{ ...d, category: isPerson(d) ? 'A person' : KINDS.includes(d.category) ? d.category : 'Other' }} onSave={save} onDelete={() => money.remove('debts', d.id).then(money.snapshot)} onClose={() => setMode(null)} />
          : mode === 'pay' ? <Form fields={PAY} start={{ amount: d.minimum_payment ? String(d.minimum_payment) : '', date: day(new Date()) }} say="Save payment" onSave={r => money.pay(d, r.amount, r.date)} onClose={() => setMode(null)} />
            : <><p className="mo-links"><button className="btn btn-career" onClick={() => setMode('pay')}>I made a payment</button><button className="wk-link" onClick={() => setMode('edit')}>{needsRate(d) ? 'Add the interest rate' : 'Change details'}</button></p>
              {on && <p>To clear it by {format(parseISO(by), 'd MMMM')}, you’d need about {pounds(on)} a month plus interest.</p>}
              {paid.slice(0, 4).map(r => <div className="mo-item" key={r.id}><span>Paid {format(parseISO(r.date), 'd MMMM')}</span><b>{exact(r.amount)} <button className="wk-link" disabled={busy} aria-label={`Undo the ${exact(r.amount)} payment`} onClick={() => run(() => money.unpay(d, r))}>Undo</button></b></div>)}
              <MakeGoal link={{ debt_id: d.id }} title={`Pay off ${d.name}`} goals={data.goals} add={money.add} /></>}
        {note}
      </div>}
    </article>
  )
}

export default function Debts({ data, money, monthly, order, setPlan, wanted }) {
  useBringUp(wanted)
  const [open, setOpen] = useState(wanted || null), [adding, setAdding] = useState(false), [want, setWant] = useState(null), { note, busy, run } = useSave()
  const list = openDebts(data.debts), done = data.debts.filter(d => !list.includes(d)), least = list.reduce((s, d) => s + minimumFor(d), 0), blind = list.filter(needsRate)
  const plan = payOff(list, monthly, order), high = payOff(list, monthly, 'interest'), low = payOff(list, monthly, 'smallest')
  const base = Math.max(5, Math.ceil(Math.max(least, monthly) / 5) * 5), top = base + Math.max(100, Math.ceil(base / 50) * 50), at = want ?? Math.min(top, base + 50), next = payOff(list, at, order)
  const sorted = [...list].sort((a, b) => (b.id === plan.first) - (a.id === plan.first) || (plan.clear[a.id] || 999) - (plan.clear[b.id] || 999)), gap = Math.abs((high.interest ?? 0) - (low.interest ?? 0))
  const add = row => money.add('debts', { ...row, original_balance: Math.max(row.original_balance || 0, row.current_balance) }).then(money.snapshot)
  return (
    <div className="mo-split">
      <section>
        <h2>What you owe</h2>
        {!list.length && <p className="wk-quiet">{done.length ? 'You don’t owe anything. Well done.' : 'Nothing here. Add a card, a loan or money you owe someone, and you’ll see when it could be gone.'}</p>}
        {sorted.map(d => <Debt key={d.id} d={d} plan={plan} multi={list.length > 1 && monthly > least} open={open === d.id} setOpen={setOpen} money={money} data={data} />)}
        {adding ? <Form fields={DEBT} say="Add debt" onSave={add} onClose={() => setAdding(false)} /> : <p className="mo-links"><button className="wk-link" onClick={() => setAdding(true)}>Add a debt</button></p>}
        {done.length > 0 && <details className="mo-done"><summary>Paid off ({done.length})</summary>{done.map(d => <div className="mo-item" key={d.id}><span>{d.name}{d.settled_at && <small>{format(new Date(d.settled_at), 'd MMMM yyyy')}</small>}</span><b>{exact(d.original_balance || 0)}</b></div>)}</details>}
      </section>
      <div>
        {list.length > 0 && <section className="mo-tip">
          <h2>{monthly > 0 ? 'What if you paid more?' : 'How much can you put in?'}</h2>
          <p aria-live="polite">{next.months == null ? `At ${pounds(at)} a month, the interest grows faster than you’d pay it off.` : plan.months == null ? `${pounds(at)} a month clears everything by ${month(next.date)}, with about ${pounds(next.interest)} in interest.` : at <= monthly ? `That’s about what you pay now.` : `${pounds(at - monthly)} more a month clears everything ${plan.months - next.months ? `${plan.months - next.months} month${plan.months - next.months === 1 ? '' : 's'} sooner, by ${month(next.date)},` : `by ${month(next.date)}`} and saves about ${pounds(Math.max(0, plan.interest - next.interest))} in interest.`}</p>
          <input type="range" aria-label="Pay each month" aria-valuetext={`${pounds(at)} a month`} min={base} max={top} step={5} value={at} onChange={e => setWant(Number(e.target.value))} />
          <div className="mo-ends"><span>{pounds(base)}</span><b>{pounds(at)} a month</b><span>{pounds(top)}</span></div>
          <button className="btn btn-career" disabled={busy || at === monthly} onClick={() => run(async () => { await setPlan({ monthly: at }); setWant(null) })}>{at === monthly ? 'This is your plan' : `Make ${pounds(at)} my plan`}</button>{note}
          {blind.length > 0 && <p className="wk-quiet">This doesn’t count interest on {blind.map(d => d.name).join(' or ')} yet. Add the rate and it will.</p>}
        </section>}
        {list.length > 1 && monthly > least && <section><h2>Which first?</h2>
          {[['interest', 'Highest interest', gap < 1 ? 'Costs about the same either way' : `Costs ${pounds(gap)} less overall`], ['smallest', 'Smallest first', `First one gone in ${Math.min(...Object.values(low.clear))} month${Math.min(...Object.values(low.clear)) === 1 ? '' : 's'}`]].map(([id, name, why]) => <div className="mo-row" key={id}><p>{name}<small>{why}</small></p>{order === id ? <span>Your choice</span> : <button className="wk-link" disabled={busy} onClick={() => run(() => setPlan({ order: id }))}>Switch</button>}</div>)}
        </section>}
        {list.length > 0 && <p className="wk-quiet mo-help">These are estimates to help you plan. If payments feel out of reach, <a href="https://www.stepchange.org" target="_blank" rel="noreferrer">StepChange</a> and <a href="https://www.moneyhelper.org.uk" target="_blank" rel="noreferrer">MoneyHelper</a> give free, private help.</p>}
      </div>
    </div>
  )
}
