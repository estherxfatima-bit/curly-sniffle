import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { toMonthly } from '../../lib/financeUtils'
import { day, exact, perMonth, pounds, when } from '../../lib/money'
import { useSave } from '../../hooks/useSave'
import { useBringUp } from '../../hooks/useBringUp'
import { Bar, Form } from './bits'
import MakeGoal from './MakeGoal'

const same = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase()
const POT = [{ key: 'name', label: 'Name', need: true }, { key: 'current_balance', label: 'In it now', type: 'money', need: true, zero: true }, { key: 'target_amount', label: 'Aiming for', type: 'money' }, { key: 'target_date', label: 'By', type: 'date' }]
const INVEST = [{ key: 'name', label: 'Name', need: true }, { key: 'current_value', label: 'Worth now', type: 'money', need: true, zero: true }, { key: 'type', label: 'Type', type: 'select', options: ['ISA', 'Pension', 'Stocks', 'Other'], start: 'Other' }, { key: 'target_amount', label: 'Aiming for', type: 'money' }]
const PLAN = [{ key: 'name', label: 'For', need: true }, { key: 'amount', label: 'How much', type: 'money', need: true }, { key: 'frequency', label: 'How often', type: 'select', options: ['monthly', 'weekly', 'annual', 'one-off'], start: 'monthly' }, { key: 'kind', label: 'Goes to', type: 'select', options: ['Savings', 'Investment'], start: 'Savings' }]
const MOVE = [{ key: 'amount', label: 'How much', type: 'money', need: true }, { key: 'date', label: 'When', type: 'date', need: true }, { key: 'note', label: 'Note' }]
const OWED = [{ key: 'person', label: 'Who', need: true }, { key: 'amount', label: 'How much', type: 'money', need: true }, { key: 'note', label: 'What for' }, { key: 'date', label: 'Since', type: 'date', need: true }, { key: 'expected_date', label: 'Expected back', type: 'date' }]
const EVERY = { monthly: 'a month', weekly: 'a week', annual: 'a year', 'one-off': 'once' }

function Pot({ kind, item, plan, txns, money, goals, wanted }) {
  const [open, setOpen] = useState(wanted === item.id), [mode, setMode] = useState(null), { note, busy, run } = useSave()
  const saving = kind === 'savings', field = saving ? 'current_balance' : 'current_value', has = Number(item[field]), aim = Number(item.target_amount || 0), waiting = txns.filter(t => t.status === 'pending'), done = txns.filter(t => t.status !== 'pending')
  const need = saving ? perMonth(aim - has, item.target_date) : null
  const says = [aim > 0 && (has >= aim ? 'You’ve got there.' : `Aiming for ${pounds(aim)}${item.target_date ? ` by ${format(parseISO(item.target_date), 'd MMMM yyyy')}` : ''}.`), need && `That’s about ${pounds(need)} a month.`, plan && `You plan ${exact(plan.amount)} ${EVERY[plan.frequency]}.`, !saving && item.type !== 'Other' && item.type].filter(Boolean)
  const edit = row => money.change(saving ? 'savings_accounts' : 'investments', item.id, saving ? { name: row.name, target_amount: row.target_amount, target_date: row.target_date, updated_at: new Date().toISOString() } : { name: row.name, type: row.type, target_amount: row.target_amount, updated_at: new Date().toISOString() }).then(now => money.move(kind, now, Math.round((row[field] - Number(now[field])) * 100) / 100, 'Balance updated'))
  return (
    <article className="mo-debt" id={`mo-${item.id}`}>
      <button type="button" aria-expanded={open} onClick={() => { setOpen(!open); setMode(null) }}><span>{item.name}</span><b>{exact(has)}</b></button>
      {says.length > 0 && <p className="wk-quiet">{says.join(' ')}</p>}
      {aim > 0 && <Bar pct={(has / aim) * 100} colour="var(--mo-fill)" label={`${Math.round((has / aim) * 100)}% there`} />}
      {waiting.map(t => <p className="mo-ask" key={t.id}>{exact(t.amount)} {t.type === 'withdrawal' ? 'out' : 'in'} on {format(parseISO(t.date), 'd MMMM')}. Did it go through? <span><button className="wk-link" disabled={busy} onClick={() => run(() => money.settle(kind, item, t, true))}>Yes</button><button className="wk-link" disabled={busy} onClick={() => run(() => money.settle(kind, item, t, false))}>No</button></span></p>)}
      {open && <div className="mo-in">
        {mode === 'plan' ? <Form fields={PLAN.slice(1, 3)} start={plan} say="Save" onSave={r => (plan ? money.change('savings_allocations', plan.id, r) : money.add('savings_allocations', { ...r, name: item.name, kind: saving ? 'Savings' : 'Investment' }))} onDelete={plan && (() => money.remove('savings_allocations', plan.id))} onClose={() => setMode(null)} />
          : mode === 'edit' ? <Form fields={saving ? POT : INVEST} start={item} onSave={edit} onDelete={() => money.remove(saving ? 'savings_accounts' : 'investments', item.id).then(money.snapshot)} onClose={() => setMode(null)} />
          : mode ? <Form key={mode} fields={MOVE} start={{ amount: mode === 'in' && plan ? String(plan.amount) : '', date: day(new Date()) }} say={mode === 'in' ? 'Add it' : 'Take it out'} onSave={r => { if (mode === 'out' && r.amount > has) throw new Error(`There’s only ${exact(has)} in it.`); return money.move(kind, item, mode === 'in' ? r.amount : -r.amount, r.note || null, r.date) }} onClose={() => setMode(null)} />
            : <><p className="mo-links"><button className="btn btn-career" onClick={() => setMode('in')}>Put money in</button><button className="wk-link" onClick={() => setMode('out')}>Take some out</button><button className="wk-link" onClick={() => setMode('edit')}>{saving ? 'Change details' : 'Update what it’s worth'}</button><button className="wk-link" onClick={() => setMode('plan')}>{plan ? 'Change the monthly amount' : 'Plan a monthly amount'}</button></p>
              {done.slice(0, 5).map(t => <div className="mo-item" key={t.id}><span>{format(parseISO(t.date), 'd MMMM')}{t.note && <small>{t.note}</small>}</span><b>{t.type === 'withdrawal' ? '-' : '+'}{exact(t.amount)}</b></div>)}
              {(aim > 0 ? <MakeGoal link={{ [saving ? 'savings_account_id' : 'investment_id']: item.id }} title={saving ? `Fill the ${item.name} pot` : `Grow my ${item.name}`} goals={goals} add={money.add} /> : <p className="wk-quiet">Add an amount to aim for and you can make it a goal.</p>)}</>}
      </div>}{note}
    </article>
  )
}

function Owed({ o, money }) {
  const [mode, setMode] = useState(null), left = Number(o.amount) - Number(o.amount_paid || 0), late = o.expected_date && o.expected_date < day(new Date())
  const paid = amount => { const total = Math.min(Number(o.amount), Number(o.amount_paid || 0) + amount), all = total >= Number(o.amount); return money.change('money_owed', o.id, { amount_paid: total, settled: all, settled_at: all ? new Date().toISOString() : null }) }
  if (mode === 'edit') return <Form fields={OWED} start={o} onSave={r => money.change('money_owed', o.id, r)} onDelete={() => money.remove('money_owed', o.id)} onClose={() => setMode(null)} />
  if (mode === 'paid') return <Form fields={[MOVE[0]]} start={{ amount: String(left) }} say={`${o.person} paid me`} onSave={r => paid(r.amount)} onClose={() => setMode(null)} />
  return <div className="mo-row"><button type="button" onClick={() => setMode('edit')}>{o.person}, {exact(left)}<small className={late ? 'mo-danger' : ''}>{[o.note, o.expected_date && when(parseISO(o.expected_date)), Number(o.amount_paid) > 0 && `${exact(o.amount_paid)} paid of ${exact(o.amount)}`].filter(Boolean).join(', ') || 'No date yet'}</small></button><button className="wk-link" onClick={() => setMode('paid')}>They paid me</button></div>
}

function Tax({ data, money }) {
  const [open, setOpen] = useState(false), self = data.income_sources.filter(i => i.is_self_employed).reduce((s, i) => s + toMonthly(Number(i.amount), i.frequency), 0)
  if (!self) return null
  return <section><h2>For tax</h2>{open ? <Form fields={[{ key: 'rate', label: 'Share to set aside', type: 'rate', need: true }]} start={{ rate: String(Math.round(data.taxRate * 100)) }} onSave={r => { if (r.rate > 100) throw new Error('Use a number from 0 to 100.'); return money.setTaxRate(r.rate / 100) }} onClose={() => setOpen(false)} />
    : <div className="mo-row"><p>{pounds(self * data.taxRate)} a month<small>{Math.round(data.taxRate * 100)}% of your self-employed income. A rough guide, not a tax bill.</small></p><button className="wk-link" onClick={() => setOpen(true)}>Change</button></div>}</section>
}

export default function Savings({ data, money, wanted }) {
  useBringUp(wanted)
  const [adding, setAdding] = useState(null), close = () => setAdding(null), [plan, setPlan] = useState(null)
  const { savings_accounts: pots, investments, savings_allocations: plans, money_owed: owed } = data, mine = (item, kind) => plans.filter(p => (p.kind === 'Investment') === (kind === 'investments') && same(p.name, item.name))
  const loose = plans.filter(p => ![...pots.map(x => [x, 'savings']), ...investments.map(x => [x, 'investments'])].some(([x, k]) => mine(x, k)[0] === p)), open = owed.filter(o => !o.settled), back = owed.filter(o => o.settled)
  return (
    <div className="mo-split">
      <div>
        <section>
          <h2>Savings</h2>
          {pots.map(p => <Pot key={p.id} kind="savings" item={p} plan={mine(p, 'savings')[0]} txns={data.savings_transactions.filter(t => t.account_id === p.id)} money={money} goals={data.goals} wanted={wanted} />)}
          {!pots.length && <p className="wk-quiet">No pots yet. Start with one thing you’re saving for.</p>}
          {adding === 'pot' ? <Form fields={POT} say="Add pot" onSave={r => money.add('savings_accounts', { ...r, starting_balance: r.current_balance }).then(money.snapshot)} onClose={close} /> : <p className="mo-links"><button className="wk-link" onClick={() => setAdding('pot')}>Add a pot</button></p>}
        </section>
        <section>
          <h2>Investments</h2>
          {investments.map(i => <Pot key={i.id} kind="investments" item={i} plan={mine(i, 'investments')[0]} txns={data.investment_transactions.filter(t => t.investment_id === i.id)} money={money} goals={data.goals} wanted={wanted} />)}
          {adding === 'invest' ? <Form fields={INVEST} say="Add investment" onSave={r => money.add('investments', { ...r, starting_value: r.current_value }).then(money.snapshot)} onClose={close} /> : <p className="mo-links"><button className="wk-link" onClick={() => setAdding('invest')}>Add an investment</button></p>}
        </section>
      </div>
      <div>
        <section>
          <h2>Owed to you</h2>
          {open.map(o => <Owed key={o.id} o={o} money={money} />)}
          {!open.length && <p className="wk-quiet">Nobody owes you anything.</p>}
          {open.length > 0 && <p className="wk-quiet">Not counted in what you have left until it arrives.</p>}
          {adding === 'owed' ? <Form fields={OWED} start={{ date: day(new Date()) }} say="Add it" onSave={r => money.add('money_owed', { ...r, amount_paid: 0 })} onClose={close} /> : <p className="mo-links"><button className="wk-link" onClick={() => setAdding('owed')}>Add money someone owes you</button></p>}
          {back.length > 0 && <details className="mo-done"><summary>Paid back ({back.length})</summary>{back.map(o => <div className="mo-item" key={o.id}><span>{o.person}{o.note && <small>{o.note}</small>}</span><b>{exact(o.amount)} <button className="wk-link" onClick={() => money.change('money_owed', o.id, { settled: false, settled_at: null, amount_paid: 0 })}>Undo</button></b></div>)}</details>}
        </section>
        {loose.length > 0 && <section>
          <h2>Also set aside each month</h2>
          <p className="wk-quiet">These don’t have a pot yet. Add one and you’ll see it fill up.</p>
          {loose.map(p => plan === p.id ? <Form key={p.id} fields={PLAN} start={p} onSave={r => money.change('savings_allocations', p.id, r)} onDelete={() => money.remove('savings_allocations', p.id)} onClose={() => setPlan(null)} />
            : adding === p.id ? <Form key={p.id} fields={p.kind === 'Investment' ? INVEST : POT} start={{ name: p.name }} say="Add pot" onSave={r => (p.kind === 'Investment' ? money.add('investments', { ...r, starting_value: r.current_value }) : money.add('savings_accounts', { ...r, starting_balance: r.current_balance })).then(money.snapshot)} onClose={close} />
              : <div className="mo-row" key={p.id}><button type="button" onClick={() => setPlan(p.id)}>{p.name}<small>{exact(p.amount)} {EVERY[p.frequency]}{p.kind === 'Investment' ? ', investment' : ''}</small></button><button className="wk-link" onClick={() => setAdding(p.id)}>Add a pot</button></div>)}
        </section>}
        <Tax data={data} money={money} />
      </div>
    </div>
  )
}
