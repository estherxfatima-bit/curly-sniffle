import '../weekly.css'
import '../finance.css'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { addDays, addMonths, differenceInCalendarDays, format, parseISO } from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { useMoney } from '../hooks/useMoney'
import { useStored } from '../hooks/useStored'
import { toMonthly } from '../lib/financeUtils'
import { allowance as work, byCategory, comingUp, debtMinimum, exact, history, interestThisMonth, limitsFor, monthOf, monthTotals, openDebts, payOff, pounds, rangeOf, toWeek, totals, weekLimits, weekOf, when, isOutside, withoutOutside, monthPlan, spending } from '../lib/money'
import ImportTransactions from '../components/finance/ImportTransactions'
import ImportsHistory from '../components/finance/ImportsHistory'
import AddLine from '../components/money/AddLine'
import Bills from '../components/money/Bills'
import CheckIn from '../components/money/CheckIn'
import Debts from '../components/money/Debts'
import Month from '../components/money/Month'
import Overview from '../components/money/Overview'
import Savings from '../components/money/Savings'
import { Bar, Side } from '../components/money/bits'

const TABS = [['overview', 'Overview'], ['month', 'Spending'], ['bills', 'Bills'], ['debts', 'Debts'], ['savings', <>Savings<i> and more</i></>]]
const sum = (l, get) => l.reduce((s, x) => s + Number(get(x) || 0), 0)

export default function FinancePage() {
  const { user } = useAuth(), money = useMoney(user.id), { data } = money, kept = useStored(user.id, 'money'), mine = kept.value?.[0] || {}
  const [params, setParams] = useSearchParams(), tab = TABS.some(t => t[0] === params.get('tab')) ? params.get('tab') : params.get('wait') ? 'month' : 'overview'
  const starts = Number(mine.starts) || 1, thisMonth = monthOf(new Date(), starts)
  const [picked, setMonth] = useState(null), [weekAt, setWeekAt] = useState(null), week = mine.by === 'week', range = week ? weekOf(weekAt || new Date()) : null, month = week ? monthOf(range.last > new Date() ? new Date() : range.last, starts) : picked || thisMonth, [side, setSide] = useState(params.get('check') ? 'check' : null), [problem, setProblem] = useState('')
  const go = id => { if (id === 'overview') { setMonth(null); setWeekAt(null) }; setParams(id === 'overview' ? {} : { tab: id }, { replace: true }); document.querySelector('.main-content')?.scrollTo(0, 0) }
  const close = () => { setSide(null); if (params.get('check')) go(tab) }

  if (!data || (kept.value === undefined && !kept.failed)) return <div className="wk mo"><p className="wk-empty">{money.failed ? <>Your money didn’t load. <button className="wk-link" onClick={money.refresh}>Try again</button></> : 'Loading…'}</p></div>

  // Settings are only ever added to what was there, and never saved if they failed to load.
  const keep = async patch => { if (kept.failed) throw new Error('Your settings didn’t load. Refresh the page and try again.'); await kept.save([{ ...mine, ...patch }]) }
  const now = new Date(), isNow = month === thisMonth, outside = mine.outside || [], limits = withoutOutside(limitsFor(data.budgets, month), outside), inside = data.variable_expenses.filter(v => !isOutside(v, outside)), everyday = { ...data, variable_expenses: inside }, debts = openDebts(data.debts)
  const monthly = Number(mine.monthly) > 0 ? Number(mine.monthly) : Math.max(debtMinimum(data.debts), sum(debts, d => d.target_monthly_payment)), order = mine.order || 'interest'
  const allowance = work({ limits, income: data.income_sources, bills: data.fixed_expenses, debts: data.debts, savings: data.savings_allocations, taxRate: data.taxRate, monthly })
  const t = monthTotals(inside, month, allowance.amount, starts), coming = comingUp({ bills: data.fixed_expenses, debts: data.debts, owed: data.money_owed })
  const w = week ? totals(inside, range, toWeek(allowance.amount)) : null, first = parseISO(`${month}-01`), span = rangeOf(month, starts), here = rangeOf(thisMonth, starts), owe = sum(debts, d => d.current_balance), saved = sum(data.savings_accounts, a => a.current_balance), invested = sum(data.investments, i => i.current_value)
  const stale = mine.checked !== thisMonth && [...debts, ...data.savings_accounts, ...data.investments].some(x => (x.updated_at || x.created_at || '').slice(0, 10) < here.from)

  const view = week ? w : t, over = view.isNow ? byCategory(view.mine, week ? weekLimits(limits) : limits).filter(c => Math.round(c.over) > 0) : []

  // What's left once everything planned is taken off, and what the things outside the budget have used of it.
  const others = spending(data.variable_expenses).filter(v => isOutside(v, outside) && v.date >= span.from && v.date <= span.to)
  const plan = monthPlan({ income: data.income_sources, bills: data.fixed_expenses, debts: data.debts, savings: data.savings_allocations, taxRate: data.taxRate, monthly, spend: limits.total || (allowance.from === 'limits' ? allowance.amount : 0) })
  const surplus = outside.length ? { items: others, spent: sum(others, v => v.amount), rest: plan.comes > 0 ? plan.rest : null } : null

  // Everything put into a named pot this month, bills included.
  const pots = Object.values([...spending(data.variable_expenses).filter(v => v.pot && v.date >= span.from && v.date <= span.to), ...data.fixed_expenses.filter(b => b.pot).map(b => ({ ...b, bill: true }))].reduce((all, x) => { const k = x.pot.trim().toLowerCase(), p = (all[k] ||= { name: x.pot.trim(), total: 0, items: [] }); p.total += Number(x.amount); p.items.push(x); return all }, {}))

  let head
  if (week && (tab === 'month' || tab === 'overview')) {
    const amount = toWeek(allowance.amount)
    head = {
      top: tab === 'overview' ? 'This week' : null, dates: true,
      big: amount == null || !w.isNow ? pounds(w.spent) : pounds(Math.abs(w.left)),
      says: amount == null ? (w.isNow ? 'spent this week' : 'spent') : !w.isNow ? `spent${w.left < 0 ? `, ${pounds(-w.left)} over` : `, ${pounds(w.left)} under`}` : w.left < 0 ? 'over this week' : `left this week${w.daysLeft > 1 ? `, about ${pounds(w.aDay)} a day` : ''}`,
      more: amount == null ? <p>Set a budget or add your income, and this shows what’s left.</p> : amount <= 0 ? <p>Your bills, debts and savings come to more than your income, by about {pounds(-amount)} a week.</p> : <><Bar pct={(w.spent / amount) * 100} mark={w.isNow ? (w.today / 7) * 100 : null} label={`${Math.round((w.spent / amount) * 100)}% spent`} /><p>You’ve spent {pounds(w.spent)} of {pounds(amount)}{allowance.from === 'income' ? ', after bills, debts and savings' : ''}.{w.isNow && t.isNow ? ` This month, ${pounds(t.spent)} of ${pounds(allowance.amount)}.` : ''}</p></>,
    }
  } else if (tab === 'month' || tab === 'overview') {
    const quiet = isNow && !t.mine.length
    const amount = allowance.amount
    const pace = quiet ? 'Nothing’s logged this month yet, so this is your whole budget.' : t.left < 0 ? 'Anything more goes on top.' : !isNow || t.finish == null ? '' : t.finish > 5 ? `At this pace you’d finish about ${pounds(t.finish)} over. Keep to ${pounds(t.aDay)} a day and you won’t.` : `At this pace you’d finish with about ${pounds(-t.finish)} to spare.`
    head = {
      big: amount == null || !isNow ? pounds(t.spent) : pounds(Math.abs(t.left)),
      says: amount == null ? (isNow ? 'spent so far' : 'spent') : !isNow ? `spent${t.left < 0 ? `, ${pounds(-t.left)} over` : ''}` : t.left < 0 ? 'over this month' : `left to spend, about ${pounds(t.aDay)} a day`,
      more: amount == null ? <p>Set a budget or add your income, and this shows what’s left.</p> : amount <= 0 ? <p>Your bills, debts and savings come to more than your income, by about {pounds(-amount)} a month.</p> : <><Bar pct={(t.spent / amount) * 100} mark={isNow ? (t.today / t.days) * 100 : null} label={`${Math.round((t.spent / amount) * 100)}% spent`} /><p>{!quiet && <>You’ve spent {pounds(t.spent)} of {pounds(amount)}{allowance.from === 'income' ? ', after bills, debts and savings' : ''}. </>}{pace}</p></>,
    }
  } else if (tab === 'bills') {
    const bills = sum(data.fixed_expenses, b => b.amount), comes = sum(data.income_sources, i => toMonthly(Number(i.amount), i.frequency)), next = coming.find(c => c.kind !== 'in')
    head = { top: 'Your bills', big: pounds(bills), says: 'every month', more: <>{comes > 0 && <><Bar pct={(bills / comes) * 100} label={`${Math.round((bills / comes) * 100)}% of what comes in`} /><p>{Math.round((bills / comes) * 100)}% of the {pounds(comes)} that comes in.</p></>}{next && <p>Next is {next.name}{next.amount ? `, ${exact(next.amount)}` : ''}. {when(next.date)}.</p>}</> }
  } else if (tab === 'debts') {
    const plan = payOff(debts, monthly, order), began = sum(debts, d => Math.max(Number(d.original_balance || 0), Number(d.current_balance))), cost = sum(debts, interestThisMonth), paid = began - owe, dueIn = sum(data.money_owed.filter(o => !o.settled), o => o.amount - (o.amount_paid || 0))
    head = { top: 'Everything you owe', big: pounds(owe), says: [paid > 0 && `${pounds(paid)} paid off so far`, dueIn > 0 && `you’re owed ${pounds(dueIn)}`].filter(Boolean).join(', '), more: debts.length ? <>{plan.date && <div className="mo-two"><p>Clear by<b>{format(plan.date, 'MMMM yyyy')}</b></p>{cost >= 1 && <p>Interest this month<b>{pounds(cost)}</b></p>}</div>}<Bar pct={(paid / began) * 100} label={`${Math.round((paid / began) * 100)}% paid off`} /><p>{monthly <= 0 ? 'Choose what you can pay each month and you’ll see when it’s gone.' : plan.months == null ? `At ${pounds(monthly)} a month it wouldn’t clear, because interest adds more than you pay.` : `At ${pounds(monthly)} a month. That’s ${plan.months} month${plan.months === 1 ? '' : 's'}${plan.interest >= 1 ? `, and about ${pounds(plan.interest)} in interest` : ''}.`}</p></> : null }
  } else {
    const worth = saved + invested - owe, then = history(data.net_worth_entries, 'net_worth', worth).findLast(e => e.date < here.from), moved = then ? worth - then.value : 0
    head = { top: owe ? 'What you have, minus what you owe' : 'What you have', big: pounds(worth), says: then && Math.abs(moved) >= 1 ? `${moved > 0 ? 'up' : 'down'} ${pounds(Math.abs(moved))} since ${format(parseISO(then.date), 'd MMMM')}` : '', more: <div className="mo-two"><p>Saved<b>{pounds(saved)}</b></p><p>Invested<b>{pounds(invested)}</b></p>{owe > 0 && <p>Owed<b>{pounds(owe)}</b></p>}</div> }
  }

  return (
    <div className="wk mo">
      <header className="wk-head mo-head">
        <div>
          {tab === 'month' && week ? <nav aria-label="Weeks"><button aria-label="The week before" onClick={() => setWeekAt(addDays(range.first, -7))}><ChevronLeft size={20} /></button><span>{w.isNow ? 'This week' : differenceInCalendarDays(now, range.first) < 14 ? 'Last week' : format(range.first, 'd MMMM')}</span><button aria-label="The week after" disabled={w.isNow} onClick={() => setWeekAt(addDays(range.first, 7))}><ChevronRight size={20} /></button>{!w.isNow && <button className="wk-today" onClick={() => setWeekAt(null)}>This week</button>}</nav> : tab === 'month' ? <nav aria-label="Months"><button aria-label="The month before" onClick={() => setMonth(monthOf(addMonths(first, -1)))}><ChevronLeft size={20} /></button><span>{format(first, first.getFullYear() === now.getFullYear() ? 'MMMM' : 'MMMM yyyy')}</span><button aria-label="The month after" disabled={isNow} onClick={() => setMonth(monthOf(addMonths(first, 1)))}><ChevronRight size={20} /></button>{!isNow && <button className="wk-today" onClick={() => setMonth(null)}>This month</button>}</nav> : <p className="mo-top">{head.top || format(first, 'MMMM')}</p>}
          {head.dates ? <p className="mo-range">{format(range.first, 'd MMM')} to {format(range.last, 'd MMM')}</p> : starts > 1 && !head.top && <p className="mo-range">{format(span.first, 'd MMM')} to {format(span.last, 'd MMM')}</p>}
          <div><h1>{head.big}</h1>{head.says && <p>{head.says}</p>}</div>
        </div>
        <div className="mo-more">{head.more}</div>
      </header>
      <div className="wk-bar-top mo-tabs"><div role="tablist" aria-label="Finance">{TABS.map(([id, name]) => <button key={id} role="tab" aria-selected={tab === id} aria-pressed={tab === id} onClick={() => go(id)}>{name}</button>)}</div>{(tab === 'month' || tab === 'overview') && <div className="mo-by" role="group" aria-label="See it by">{[['week', 'Week'], ['month', 'Month']].map(([id, name]) => <button key={id} type="button" aria-pressed={week === (id === 'week')} onClick={() => { setMonth(null); setWeekAt(null); keep({ by: id }).catch(e => setProblem(e.message)) }}>{name}</button>)}</div>}</div>
      {problem && <p className="wk-error" role="alert">{problem}</p>}
      {stale && (tab === 'debts' || tab === 'savings' || (tab === 'overview' && differenceInCalendarDays(now, here.first) < 7)) && <p className="wk-ask"><span>Are your balances still right? It takes a minute.</span><button className="btn btn-career" onClick={() => setSide('check')}>Check them</button></p>}

      {(tab === 'overview' || tab === 'month') && over.length > 0 && <p className="mo-over" role="status"><b>{over.map(c => `${c.name} is ${pounds(c.over)} over`).join(', ')}</b> {week ? 'this week' : 'this month'}.</p>}
      {(tab === 'overview' || (tab === 'month' && (week ? w.isNow : isNow))) && <AddLine data={data} money={money} onUpload={() => setSide('upload')} onWait={row => money.add('money_waits', row)} />}
      {tab === 'overview' && <Overview data={everyday} outside={surplus} week={week ? w : null} month={thisMonth} starts={starts} limits={limits} allowance={allowance} monthly={monthly} order={order} coming={coming} go={go} />}
      {tab === 'month' && <Month data={everyday} pots={pots} surplus={surplus} outside={outside} setOutside={list => keep({ outside: list })} month={month} week={week} range={week ? range : span} t={week ? w : t} amount={allowance.amount} starts={starts} setStarts={async n => { await keep({ starts: n }); setMonth(null) }} limits={week ? weekLimits(limits) : limits} monthLimits={limits} monthly={monthly} order={order} coming={coming} money={money} go={go} openWaits={!!params.get('wait')} />}
      {tab === 'bills' && <Bills data={data} coming={coming} money={money} />}
      {tab === 'debts' && <Debts data={data} money={money} monthly={monthly} order={order} setPlan={keep} wanted={params.get('open')} />}
      {tab === 'savings' && <Savings data={data} money={money} wanted={params.get('open')} />}

      {side === 'check' && <Side title="Your balances" onClose={close}><CheckIn data={data} money={money} onDone={async () => { await keep({ checked: thisMonth }); close() }} /></Side>}
      {side === 'past' && <Side title="Past uploads" onClose={close}><ImportsHistory userId={user.id} onUndone={money.refresh} /></Side>}
      {side === 'upload' && <ImportTransactions userId={user.id} myName={user.user_metadata?.full_name || ''} categoryRules={data.expense_category_rules} existingExpenses={data.variable_expenses} bills={data.fixed_expenses} debts={debts} onPayDebt={money.pay} accounts={mine.accounts || []} onAccounts={accounts => keep({ accounts }).catch(e => { setProblem(e.message); throw e })} onPast={() => setSide('past')} onCommitted={money.refresh} onClose={close} />}
    </div>
  )
}
