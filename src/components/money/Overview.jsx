import { format, parseISO } from 'date-fns'
import { byCategory, exact, history, interestThisMonth, monthPlan, monthTotals, openDebts, payOff, pounds, toWeek, weekLimits, when } from '../../lib/money'
import { Bar } from './bits'

const sum = (l, get) => l.reduce((s, x) => s + Number(get(x) || 0), 0)

function Card({ title, big, note, onOpen, half, children }) {
  return (
    <article className={`mo-card ${half ? 'half' : ''}`}>
      <button type="button" onClick={onOpen}><h2>{title}</h2><span>Open</span></button>
      {big && <p className="mo-big">{big}</p>}{note && <p className="wk-quiet">{note}</p>}
      {children}
    </article>
  )
}

const Rows = ({ rows }) => <div className="mo-mini">{rows.map(r => <div key={r.id}><p><span>{r.name}</span><b className={r.bad ? 'mo-danger' : ''}>{r.says}</b></p>{r.pct != null ? <Bar pct={r.pct} colour={r.colour} label={r.label || r.says} /> : r.note && <small className={r.bad ? 'mo-danger' : ''}>{r.note}</small>}</div>)}</div>

// A plain line of how something has changed. Dates are spaced as they really were.
function Line({ points, colour, label }) {
  if (points.length < 3) return null
  const at = p => parseISO(p.date).getTime(), x0 = at(points[0]), x1 = at(points.at(-1)), vals = points.map(p => p.value), lo = Math.min(...vals), hi = Math.max(...vals)
  const xy = points.map(p => [4 + ((at(p) - x0) / (x1 - x0 || 1)) * 292, 66 - ((p.value - lo) / (hi - lo || 1)) * 56])
  return (
    <figure className="mo-line">
      <svg viewBox="0 0 300 74" role="img" aria-label={`${label}: ${pounds(vals[0])} on ${format(x0, 'd MMMM')}, ${pounds(vals.at(-1))} now`}>
        <polyline points={xy.map(p => p.map(n => n.toFixed(1)).join()).join(' ')} style={{ stroke: colour }} />
        {xy.map(([x, y], i) => <circle key={points[i].date} cx={x} cy={y} r={i === xy.length - 1 ? 4.5 : 9} className={i === xy.length - 1 ? '' : 'hit'} style={{ fill: colour }}><title>{`${format(parseISO(points[i].date), 'd MMMM')}: ${pounds(points[i].value)}`}</title></circle>)}
      </svg>
      <figcaption><span>{format(x0, 'd MMM')}, {pounds(vals[0])}</span><span>Now</span></figcaption>
    </figure>
  )
}

export default function Overview({ data, outside, week, month, starts, limits, allowance, monthly, order, coming, go }) {
  const debts = openDebts(data.debts), pots = data.savings_accounts, inv = data.investments, owed = data.money_owed.filter(o => !o.settled)
  const saved = sum(pots, p => p.current_balance), invested = sum(inv, i => i.current_value), owe = sum(debts, d => d.current_balance), worth = saved + invested - owe
  const plan = monthPlan({ income: data.income_sources, bills: data.fixed_expenses, debts: data.debts, savings: data.savings_allocations, taxRate: data.taxRate, monthly, spend: limits.total || (allowance.from === 'limits' ? allowance.amount : 0) })
  const t = week || monthTotals(data.variable_expenses, month, allowance.amount, starts), spend = week ? toWeek(allowance.amount) : allowance.amount, cats = byCategory(t.mine, week ? weekLimits(limits) : limits).slice(0, 3), most = Math.max(1, ...cats.map(c => c.spent))
  const next = coming.filter(c => c.kind === 'bill').slice(0, 3), clear = payOff(debts, monthly, order), began = sum(debts, d => Math.max(Number(d.original_balance || 0), Number(d.current_balance))), cost = sum(debts, interestThisMonth)
  const over = t.isNow && t.finish > 0 ? t.finish : 0, rest = plan.rest - over
  const total = Math.max(plan.comes, sum(plan.parts, p => p.amount)), go2 = { bills: 'bills', spend: 'month', save: 'savings', debt: 'debts' }
  const topPot = Math.max(1, ...pots.map(p => Number(p.current_balance))), topInv = Math.max(1, ...inv.map(i => Number(i.current_value))), planned = sum(data.savings_allocations.filter(s => s.kind === 'Investment' && s.frequency === 'monthly'), s => s.amount)
  const people = Object.values(owed.reduce((all, o) => { const k = o.person.trim().toLowerCase(); (all[k] ||= { id: k, name: o.person.trim(), amount: 0 }).amount += o.amount - (o.amount_paid || 0); return all }, {})).sort((a, b) => b.amount - a.amount), dueIn = sum(people, p => p.amount)
  return (
    <div className="mo-cards">
      <article className="mo-card wide mo-plan">
        <h2>Your month</h2>
        {plan.comes > 0 ? <>
          <p className="mo-big">{pounds(plan.comes)} <small>comes in</small></p>
          <div className="mo-stack" role="group" aria-label="Where this month’s money goes, tap a part for its detail">{plan.parts.map(p => <button type="button" key={p.id} className={p.id} style={{ flexGrow: p.amount / total }} onClick={() => go(go2[p.id])} aria-label={`${p.name}, ${pounds(p.amount)}${p.id === 'spend' ? `. ${pounds(t.spent)} actually spent so far` : ''}. See the detail.`}>{p.id === 'spend' && p.amount > 0 && <i className={`mo-so-far ${t.spent > p.amount ? 'over' : ''}`} style={{ width: `${Math.min(100, (t.spent / p.amount) * 100)}%` }} />}</button>)}{rest > 0 && <i className="rest" style={{ flexGrow: rest / total }} title="Left over" />}</div>
          <div className="mo-key">{plan.parts.map(p => <button type="button" key={p.id} onClick={() => go(go2[p.id])}><i className={p.id} /><span>{p.name}</span><b>{pounds(p.amount)}</b>{p.id === 'spend' && <small>{pounds(t.spent)} spent so far</small>}</button>)}<p><i className="rest" /><span>{rest >= 0 ? 'Left over' : 'Short by'}</span><b className={rest < 0 ? 'mo-danger' : ''}>{pounds(Math.abs(rest))}</b>{over > 0 && <small className="mo-danger">About {pounds(over)} over budget at this rate</small>}</p></div>
          {outside?.spent > 0 && <p className="wk-quiet">{pounds(outside.spent)} of what’s left over has been used, so {outside.spent > rest ? `you’re ${pounds(outside.spent - Math.max(0, rest))} short` : `${pounds(rest - outside.spent)} is spare`}.</p>}
        </> : <p className="wk-quiet">Add your income and you’ll see where it all goes.</p>}
      </article>
      <Card title="What you have" big={pounds(worth)} note={owe ? 'after what you owe' : ''} onOpen={() => go('savings')}><Line points={history(data.net_worth_entries, 'net_worth', worth)} colour="var(--text)" label="What you have" /></Card>

      <Card title="Spending" big={pounds(t.spent)} note={`${spend > 0 ? `of ${pounds(spend)} ` : ''}this ${week ? 'week' : 'month'}`} onOpen={() => go('month')}>
        <Rows rows={cats.map(c => ({ id: c.name, name: c.name, says: c.limit ? `${pounds(c.spent)} of ${pounds(c.limit)}` : pounds(c.spent), pct: (c.spent / (c.limit || most)) * 100, colour: c.over ? 'var(--danger)' : 'var(--mo-spend)', bad: c.over > 0 }))} />
      </Card>
      <Card title="Bills" big={data.fixed_expenses.length ? pounds(sum(data.fixed_expenses, b => b.amount)) : ''} note={data.fixed_expenses.length ? 'every month' : 'Add your bills and what’s next shows here.'} onOpen={() => go('bills')}>
        <Rows rows={next.map(c => ({ id: c.id, name: c.name, says: exact(c.amount), note: when(c.date) }))} />
      </Card>
      <Card half title="Debts" big={debts.length ? pounds(owe) : ''} note={!debts.length ? 'Nothing owed.' : [clear.date ? `clear by ${format(clear.date, 'MMMM yyyy')}` : 'left to pay', cost >= 1 && `${pounds(cost)} interest this month`].filter(Boolean).join(', ')} onOpen={() => go('debts')}>
        {debts.length > 0 && <Rows rows={debts.length > 1 ? debts.slice(0, 3).map(d => { const b = Math.max(Number(d.original_balance || 0), Number(d.current_balance)); return { id: d.id, name: d.name, says: exact(d.current_balance), pct: ((b - d.current_balance) / b) * 100, colour: 'var(--mo-debt)', label: 'paid off' } }) : [{ id: 'paid', name: debts[0].name, says: `${Math.round(((began - owe) / began) * 100)}% paid off`, pct: ((began - owe) / began) * 100, colour: 'var(--mo-debt)' }]} />}
      </Card>
      <Card half title="Savings" big={pots.length ? pounds(saved) : ''} note={pots.length ? `in ${pots.length} pot${pots.length === 1 ? '' : 's'}` : 'No pots yet.'} onOpen={() => go('savings')}>
        <Rows rows={[...pots].sort((a, b) => b.current_balance - a.current_balance).slice(0, 3).map(p => ({ id: p.id, name: p.name, says: exact(p.current_balance), pct: (p.current_balance / topPot) * 100, colour: 'var(--mo-save)' }))} />
      </Card>
      <Card half title="Investments" big={inv.length ? pounds(invested) : ''} note={!inv.length ? 'Nothing here yet.' : planned ? `${pounds(planned)} a month planned` : ''} onOpen={() => go('savings')}>
        {inv.length > 1 ? <Rows rows={inv.slice(0, 3).map(i => ({ id: i.id, name: i.name, says: exact(i.current_value), pct: (i.current_value / topInv) * 100, colour: 'var(--mo-save)' }))} /> : inv.length > 0 && <Line points={history(data.net_worth_entries, 'total_investments', invested)} colour="var(--mo-save)" label="Investments" />}
      </Card>
      <Card half title="Owed to you" big={owed.length ? pounds(dueIn) : ''} note={owed.length ? 'not counted until it arrives' : 'Nobody owes you anything.'} onOpen={() => go('savings')}>
        <Rows rows={people.slice(0, 3).map(p => ({ id: p.id, name: p.name, says: exact(p.amount), pct: (p.amount / people[0].amount) * 100, colour: 'var(--text-3)' }))} />
      </Card>
    </div>
  )
}
