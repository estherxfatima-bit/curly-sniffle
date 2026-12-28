import { useState } from 'react'
import { format } from 'date-fns'
import { toMonthly } from '../../lib/financeUtils'
import { exact, nextOn, pounds } from '../../lib/money'
import { Form } from './bits'
import { Due } from './Month'

const CATS = ['Housing', 'Transport', 'Food', 'Subscriptions', 'Health', 'Education', 'Entertainment', 'Other']
const BILL = [{ key: 'name', label: 'Bill', need: true }, { key: 'amount', label: 'Each month', type: 'money', need: true }, { key: 'due_day', label: 'Day it leaves', type: 'day', hint: 'A number, like 1 or 28' }, { key: 'category', label: 'Type', type: 'select', options: CATS, start: 'Other' }, { key: 'pot', label: 'Goes into a pot', hint: 'Its name, like HyperJar, if it does' }]
const PAY = [{ key: 'name', label: 'From', need: true }, { key: 'amount', label: 'How much', type: 'money', need: true }, { key: 'frequency', label: 'How often', type: 'select', options: ['monthly', 'weekly', 'annual', 'one-off'], start: 'monthly' }, { key: 'is_self_employed', label: 'Self-employed, so set some aside for tax', type: 'check' }]
const EVERY = { monthly: 'every month', weekly: 'every week', annual: 'every year', 'one-off': 'once' }

export default function Bills({ data, coming, money }) {
  const [open, setOpen] = useState(null), close = () => setOpen(null)
  const { add, change, remove } = money, bills = [...data.fixed_expenses].sort((a, b) => (a.due_day ? nextOn(a.due_day) : 1e14) - (b.due_day ? nextOn(b.due_day) : 1e14) || a.name.localeCompare(b.name)), bare = bills.filter(b => !b.due_day).length
  const others = coming.filter(c => c.kind !== 'bill')
  return (
    <div className="mo-split">
      <section>
        <h2>In the order they leave</h2>
        {bare > 0 && <p className="wk-quiet">{bare === bills.length ? 'Tap a bill to add the day it leaves.' : `${bare} still need${bare === 1 ? 's' : ''} a date.`} You’ll get an alert three days before, and on the day.</p>}
        {bills.map(b => open === b.id ? <Form key={b.id} fields={BILL} start={{ ...b, category: CATS.includes(b.category) ? b.category : 'Other' }} onSave={row => change('fixed_expenses', b.id, { ...row, pot: row.pot || null })} onDelete={() => remove('fixed_expenses', b.id)} onClose={close} />
          : <button type="button" className="mo-row" key={b.id} onClick={() => setOpen(b.id)}><p>{b.name}<small>{b.due_day ? format(nextOn(b.due_day), 'EEEE d MMMM') : 'Add a date'}</small></p><b>{exact(b.amount)}</b></button>)}
        {open === 'bill' ? <Form fields={BILL} say="Add bill" onSave={row => add('fixed_expenses', { ...row, pot: row.pot || null })} onClose={close} /> : <p className="mo-links"><button className="wk-link" onClick={() => setOpen('bill')}>Add a bill</button></p>}
      </section>
      <div>
        <section>
          <h2>Money coming in</h2>
          {data.income_sources.map(i => open === i.id ? <Form key={i.id} fields={PAY} start={i} onSave={row => change('income_sources', i.id, row)} onDelete={() => remove('income_sources', i.id)} onClose={close} />
            : <button type="button" className="mo-row" key={i.id} onClick={() => setOpen(i.id)}><p>{i.name}<small>{EVERY[i.frequency] || i.frequency}{i.frequency === 'weekly' || i.frequency === 'annual' ? `, about ${pounds(toMonthly(Number(i.amount), i.frequency))} a month` : ''}{i.is_self_employed ? ', self-employed' : ''}</small></p><b>{exact(i.amount)}</b></button>)}
          {open === 'pay' ? <Form fields={PAY} say="Add income" onSave={row => add('income_sources', row)} onClose={close} /> : <p className="mo-links"><button className="wk-link" onClick={() => setOpen('pay')}>Add income</button></p>}
        </section>
        {others.length > 0 && <section><h2>Also this month</h2>{others.map(c => <Due key={c.kind + c.id} c={c} />)}</section>}
      </div>
    </div>
  )
}
