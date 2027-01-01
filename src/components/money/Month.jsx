import { useState } from 'react'
import { addDays, addMonths, format, parseISO } from 'date-fns'
import { VARIABLE_CATS } from '../../lib/financeUtils'
import { budgetState, byCategory, byDayIn, catOf, exact, fromWeek, insight, openDebts, payOff, pounds, rangeOf, startName, toWeek, weekLimits, weekOf, weeksOf, when } from '../../lib/money'
import { useSave } from '../../hooks/useSave'
import Ring from '../ui/Ring'
import { Bar, Form } from './bits'
import { Items } from './Spend'

// Kept as monthly amounts, but you can type them for a week or a month.
function Limits({ monthly, budgets, month, week, outside, setOutside, add, change, onClose }) {
  const [out, setOut] = useState(outside)
  const [by, setBy] = useState(week ? 'week' : 'month'), [every, setEvery] = useState(true), show = n => (n ? String(by === 'week' ? toWeek(n) : n) : '')
  const fields = [{ key: 'total', label: 'Everything together', type: 'money' }, ...VARIABLE_CATS.map(c => ({ key: c, label: c, type: 'money', when: () => !out.includes(c) }))]
  const start = { total: show(monthly.total), ...Object.fromEntries(VARIABLE_CATS.map(c => [c, show(monthly.cats[c])])) }
  const save = async row => {
    for (const key of Object.keys(row)) {
      if (Number(row[key] || 0) === Number(start[key] || 0)) continue // left alone, so it stays exact
      const category = key === 'total' ? null : key, amount = by === 'week' ? fromWeek(row[key] || 0) : row[key] || 0
      for (const month_year of every ? [month, 'default'] : [month]) {
        const had = budgets.find(b => b.month_year === month_year && b.category === category)
        if (had ? Number(had.amount) !== amount : true) await (had ? change('budgets', had.id, { amount }) : add('budgets', { category, amount, month_year }))
      }
    }
    if (out.join() !== outside.join()) await setOutside(out)
  }
  return (
    <div className="mo-in">
      <h3>Not part of your budget</h3>
      <p className="wk-quiet">Tap anything that’s only now and then, like a haircut. It comes out of what’s left over each month instead, and so do one-offs.</p>
      <div className="fd-chips mo-out" role="group" aria-label="Not part of your budget">{VARIABLE_CATS.map(c => <button type="button" key={c} aria-pressed={out.includes(c)} onClick={() => setOut(out.includes(c) ? out.filter(x => x !== c) : [...out, c])}>{c}</button>)}</div>
      <h3>Your budgets are for</h3>
      <div className="mo-by" role="group" aria-label="Budgets are for">{[['week', 'A week'], ['month', 'A month']].map(([id, name]) => <button key={id} type="button" aria-pressed={by === id} onClick={() => setBy(id)}>{name}</button>)}</div>
      <p className="wk-quiet">{by === 'week' ? 'Set £30 a week and Month shows £130, because some months have more than four weeks.' : 'Set £130 a month and Week shows £30.'}</p>
      <Form key={by} fields={fields} start={start} say="Save budgets" onSave={save} onClose={onClose}><label className="mo-check"><input type="checkbox" checked={every} onChange={e => setEvery(e.target.checked)} />Use these for the months after this too</label></Form>
    </div>
  )
}

// Which day your money starts again.
const cap = t => t[0].toUpperCase() + t.slice(1)
const STARTS = [31, ...Array.from({ length: 30 }, (_, i) => i + 1)].map(n => [n, n === 31 ? 'The last day of the month' : cap(startName(n))])
function StartDay({ starts, onSave, onClose }) {
  return <Form fields={[{ key: 'starts', label: 'My budget starts again on', type: 'select', options: STARTS.map(s => s[1]), hint: 'Pick the day you get paid. Each person has their own.' }]} start={{ starts: STARTS.find(s => s[0] === starts)[1] }} onSave={row => onSave(STARTS.find(s => s[1] === row.starts)[0])} onClose={onClose} />
}

function Went({ cats, t, amount, surplus, outside, setOutside, limits, monthLimits, budgets, month, week, money, now, starts, setStarts }) {
  const [open, setOpen] = useState(null), [every, setEvery] = useState(false), [editing, setEditing] = useState(false), [paid, setPaid] = useState(false)
  const mine = cats.filter(c => c.limit), rest = cats.filter(c => !c.limit), shown = cats.find(c => c.name === open), most = Math.max(1, ...rest.map(c => c.spent))
  if (editing) return <Limits monthly={monthLimits} outside={outside} setOutside={setOutside} budgets={budgets} month={month} week={week} add={money.add} change={money.change} onClose={() => setEditing(false)} />
  return (
    <>
      {!cats.length && <p className="wk-quiet">Nothing logged {now ? (week ? 'this week yet' : 'yet') : week ? 'that week' : 'that month'}.</p>}
      {mine.length > 0 && <div className="mo-budgets">{mine.map(c => { const st = budgetState(c, t); return (
        <button type="button" key={c.name} className={`mo-budget ${st.id}`} aria-expanded={open === c.name} onClick={() => setOpen(open === c.name ? null : c.name)}>
          <Ring pct={Math.round((c.spent / c.limit) * 100)} size={84} /><span><em>{c.name}</em><b>{st.says}</b><small>{pounds(c.spent)} of {pounds(c.limit)}{st.note && `. ${st.note}`}</small></span>
        </button>) })}</div>}
      {shown && mine.includes(shown) && <div className="mo-in"><h3>{shown.name}</h3>{shown.items.length ? <Items dates items={shown.items} all={money.data.variable_expenses} money={money} /> : <p className="wk-quiet">Nothing here yet.</p>}</div>}
      {rest.length > 0 && <>{mine.length > 0 && <><h3 className="mo-nob mo-nob-sum">No budget set<b>{pounds(rest.reduce((n, c) => n + c.spent, 0))}</b></h3>{amount > 0 && <p className="wk-quiet">{now ? 'Already taken off' : 'Counted in'} your {pounds(amount)} for the {week ? 'week' : 'month'}.</p>}</>}{(every ? rest : rest.slice(0, 5)).map(c => (
        <div className="mo-cat" key={c.name}>
          <button type="button" aria-expanded={open === c.name} onClick={() => setOpen(open === c.name ? null : c.name)}><span>{c.name}</span><b>{pounds(c.spent)}</b></button>
          {!mine.length && <Bar pct={(c.spent / most) * 100} colour="var(--text-3)" label="No budget set" />}
          {open === c.name && <div className="mo-in">{c.items.length ? <Items dates items={c.items} all={money.data.variable_expenses} money={money} /> : <p className="wk-quiet">Nothing here yet.</p>}</div>}
        </div>))}</>}
      {surplus && (() => { const { items, spent, rest: spare } = surplus, over = spare != null && spent > Math.max(0, spare), pct = spare > 0 ? Math.round((spent / spare) * 100) : spent ? 100 : 0; return <>
        <h3 className="mo-nob">From what’s left over{week ? ' this month' : ''}</h3>
        <button type="button" className={`mo-budget mo-spare ${over ? 'over' : ''}`} aria-expanded={open === 'spare'} onClick={() => setOpen(open === 'spare' ? null : 'spare')}>{spare != null && <Ring pct={pct} size={84} />}<span><em>{[...outside, 'one-offs'].join(', ')}</em><b>{spare == null ? `${pounds(spent)} spent` : over ? `${pounds(spent - Math.max(0, spare))} too much` : `${pounds(spare - spent)} spare`}</b><small>{spare == null ? 'Add your income in Bills to see what’s left over' : `${pounds(spent)} used of ${pounds(Math.max(0, spare))}`}</small></span></button>
        {open === 'spare' && <div className="mo-in">{items.length ? <Items dates items={items} all={money.data.variable_expenses} money={money} /> : <p className="wk-quiet">Nothing yet this month.</p>}</div>}</> })()}
      <p className="mo-links">{rest.length > 5 && <button className="wk-link" onClick={() => setEvery(!every)}>{every ? 'Show fewer' : `See all ${rest.length}`}</button>}<button className="wk-link" onClick={() => setEditing(true)}>{limits.total || mine.length ? 'Change budgets' : 'Set budgets'}</button>{!week && !paid && <button className="wk-link" onClick={() => setPaid(true)}>Budget starts on {startName(starts)}</button>}</p>
      {paid && <StartDay starts={starts} onSave={setStarts} onClose={() => setPaid(false)} />}
    </>
  )
}

// The month as its weeks, each against a week's budget.
function Weeks({ list, range, limits, amount, money }) {
  const [on, setOn] = useState(null), weeks = weeksOf(list, range), per = toWeek(amount), lim = weekLimits(limits), most = Math.max(1, ...weeks.map(w => w.spent))
  return (
    <>
      {weeks.map(w => { const over = per > 0 && Math.round(w.spent) > per, open = on === w.from, cats = byCategory(w.mine, lim).filter(c => c.spent); return (
        <div className="mo-cat mo-wk" key={w.from}>
          <button type="button" aria-expanded={open} onClick={() => setOn(open ? null : w.from)}><span>{w.isNow ? 'This week' : `${format(w.first, 'd MMM')} to ${format(w.last, 'd MMM')}`}</span><b className={over ? 'mo-danger' : ''}>{per > 0 ? `${pounds(w.spent)} of ${pounds(per)}${over ? `, ${pounds(w.spent - per)} over` : ''}` : pounds(w.spent)}</b></button>
          <Bar pct={(w.spent / (per > 0 ? per : most)) * 100} colour={over ? 'var(--danger)' : 'var(--mo-fill)'} label={per > 0 ? `${Math.round((w.spent / per) * 100)}% of a week’s budget` : pounds(w.spent)} />
          {open && <div className="mo-in">{cats.length ? cats.map(c => <section key={c.name}><h3>{c.name}<b className={c.over ? 'mo-danger' : ''}>{c.limit ? `${pounds(c.spent)} of ${pounds(c.limit)}` : pounds(c.spent)}</b></h3><Items dates items={c.items} all={money.data.variable_expenses} money={money} /></section>) : <p className="wk-quiet">Nothing logged.</p>}</div>}
        </div>) })}
      <p className="wk-quiet">Weeks run Monday to Sunday, so the first and last can include days from the month next door.</p>
    </>
  )
}

function Days({ list, range, week, allowed, money, now }) {
  const [on, setOn] = useState(null)
  const d = byDayIn(list, range), all = d.weeks.flatMap(w => w.days), most = Math.max(1, ...all.map(x => x.spent)), pick = all.find(x => x.key === on)
  return (
    <>
      <div className="mo-three">{now && <><p>Today<b>{pounds(d.today)}</b></p>{!week && <p>This week<b>{pounds(d.week)}</b></p>}</>}<p>Average day<b>{pounds(d.usual)}</b></p></div>
      <div className={`mo-weeks ${week ? 'one' : ''}`} style={{ gridTemplateColumns: d.weeks.map(w => `${w.days.length}fr`).join(' ') }}>
        {d.weeks.map(w => <div key={w.id}><div>{w.days.map(x => <button type="button" key={x.key} disabled={x.ahead} aria-pressed={on === x.key} aria-label={`${format(x.date, 'EEEE d MMMM')}, ${pounds(x.spent)}`} onClick={() => setOn(on === x.key ? null : x.key)}><i className={allowed && x.spent > allowed * 1.5 ? 'over' : ''} style={{ height: `${x.spent ? Math.max(4, (x.spent / most) * 100) : 2}%` }} />{week && <span>{format(x.date, 'EEE')}</span>}</button>)}</div><p><b>{w.days.every(x => x.ahead) ? '' : pounds(w.spent)}</b><small>{w.days.length > 1 ? `${format(w.days[0].date, 'd')} to ${format(w.days.at(-1).date, 'd')}` : format(w.days[0].date, 'd')}</small></p></div>)}
      </div>
      {pick ? <div className="mo-in"><h3>{format(pick.date, 'EEEE d MMMM')}, {pounds(pick.spent)}</h3>{pick.items.length ? <Items items={pick.items} all={money.data.variable_expenses} money={money} /> : <p className="wk-quiet">Nothing spent.</p>}</div>
        : <p className="wk-quiet">Tap a day to see what you bought.{allowed ? ` Red is well over ${pounds(allowed)}, your share for one day.` : ''}</p>}
    </>
  )
}

function Waits({ waits, money }) {
  const { note, busy, run } = useSave()
  const decide = (w, outcome) => run(async () => {
    if (outcome === 'bought') await money.add('variable_expenses', { name: w.name, amount: w.amount, category: w.category || 'Other', date: format(new Date(), 'yyyy-MM-dd') })
    await money.change('money_waits', w.id, { outcome, decided_at: new Date().toISOString() })
  })
  const open = waits.filter(w => !w.outcome), kept = waits.filter(w => w.outcome === 'skipped').reduce((s, w) => s + Number(w.amount), 0)
  return (
    <>
      {open.map(w => <div className="mo-row" key={w.id}><p>{w.name}, {exact(w.amount)}<small>{new Date(w.decide_at) <= new Date() ? 'Your 48 hours are up. Still want it?' : `Decide ${when(new Date(w.decide_at)).toLowerCase().replace(/^(\w+day) .*/, (_, x) => `on ${x[0].toUpperCase()}${x.slice(1)}`)}`}</small></p><span><button className="wk-link" disabled={busy} onClick={() => decide(w, 'bought')}>Buy it</button><button className="wk-link" disabled={busy} onClick={() => decide(w, 'skipped')}>Skip it</button></span></div>)}
      {!open.length && <p className="wk-quiet">Tempted by something? Type it at the top with the price, then choose “Wait 48 hours”.</p>}
      {kept > 0 && <p className="wk-quiet">You’ve skipped {pounds(kept)} so far.</p>}{note}
    </>
  )
}

export default function Month({ data, pots, surplus, outside, setOutside, month, week, range, t, amount, starts, setStarts, limits, monthLimits, monthly, order, coming, money, go, openWaits }) {
  const [view, setView] = useState('went'), [more, setMore] = useState(openWaits ? 'wait' : null)
  const cats = byCategory(t.mine, limits), waits = data.money_waits
  const tip = insight(data.variable_expenses, month, monthLimits, starts), debts = openDebts(data.debts)
  const base = tip && monthly > 0 && debts.length ? payOff(debts, monthly, order) : null, faster = base ? payOff(debts, monthly + tip.frees, order) : null
  const ready = waits.filter(w => !w.outcome && new Date(w.decide_at) <= new Date()).length, held = waits.filter(w => !w.outcome).length
  const before = format(addMonths(parseISO(`${month}-01`), -1), 'yyyy-MM'), past = week ? weekOf(addDays(range.first, -7)) : rangeOf(before, starts), upTo = t.isNow ? format(addDays(past.first, t.today - 1), 'yyyy-MM-dd') : past.to
  const then = data.variable_expenses.filter(v => !v.is_transfer && v.date >= past.from && v.date <= past.to && v.date <= upTo)
  const was = byCategory(then, limits), spentThen = then.reduce((s, v) => s + Number(v.amount), 0), name = week ? (t.isNow ? 'last week' : 'the week before') : format(parseISO(`${before}-01`), 'MMMM')
  const weeksRange = week ? rangeOf(month, starts) : range // week view looks at one week at a time, but "week by week" still wants the whole month it falls in
  return (
    <>
      <div className="mo-split">
        <section>
          <div className="mo-switch" role="group" aria-label="Show spending"><button aria-pressed={view === 'went'} onClick={() => setView('went')}>Where it went</button><button aria-pressed={view === 'weeks'} onClick={() => setView('weeks')}>Week by week</button><button aria-pressed={view === 'days'} onClick={() => setView('days')}>Day by day</button></div>
          {view === 'weeks' ? <Weeks key={weeksRange.from} list={data.variable_expenses} range={weeksRange} limits={monthLimits} amount={amount} money={money} /> : view !== 'days' ? <Went key={range.from} t={t} amount={week ? toWeek(amount) : amount} surplus={surplus} outside={outside} setOutside={setOutside} cats={cats} limits={limits} monthLimits={monthLimits} budgets={data.budgets} month={month} week={week} money={money} now={t.isNow} starts={starts} setStarts={setStarts} /> : <Days key={range.from} list={data.variable_expenses} range={range} week={week} allowed={t.allowed} money={money} now={t.isNow} />}
        </section>
        <div>
          {tip && (!week || t.isNow) && <section className="mo-tip"><h2>{tip.name} is pushing it up</h2><p>{tip.times} times this month, about {pounds(tip.each)} each{tip.days ? `, mostly ${tip.days}` : ''}. {tip.over ? `That’s ${pounds(tip.over)} over your budget.` : tip.more >= 10 ? `That’s ${pounds(tip.more)} more than usual by now.` : ''}</p>
            <p>{tip.fewer === 1 ? 'One' : 'Two'} fewer a week frees up about {pounds(tip.frees)} a month.{faster?.months && base.months && base.months > faster.months ? ` Put towards your debts, you’d be clear in ${faster.months} month${faster.months === 1 ? '' : 's'} instead of ${base.months}.` : ''}</p></section>}
          {t.isNow && <section><h2>Coming up</h2>{coming.slice(0, 3).map(c => <Due key={c.kind + c.id} c={c} />)}{!coming.length && <p className="wk-quiet">{data.fixed_expenses.length ? 'Your bills need a date to show here.' : 'Add your bills and they’ll show here before they’re due.'}</p>}<p className="mo-links"><button className="wk-link" onClick={() => go('bills')}>{coming.length > 3 ? `See all ${coming.length}` : 'Go to Bills'}</button></p></section>}
        </div>
      </div>
      <div className="mo-tuck">
        {pots.length > 0 && <section><button type="button" aria-expanded={more === 'pots'} onClick={() => setMore(more === 'pots' ? null : 'pots')}><span>Put in pots{week ? ' this month' : ''}</span><b>{pounds(pots.reduce((n, p) => n + p.total, 0))}</b></button>{more === 'pots' && pots.map(p => <div className="mo-pot" key={p.name}><h3>{p.name}<b>{exact(p.total)}</b></h3>{p.items.map(x => <div className="mo-row" key={x.id}><p>{x.name}<small>{x.bill ? 'Bill, every month' : `${catOf(x)}, ${format(parseISO(x.date), 'EEE d MMM')}`}</small></p><b>{exact(x.amount)}</b></div>)}</div>)}</section>}
        {t.isNow && <section><button type="button" aria-expanded={more === 'wait'} onClick={() => setMore(more === 'wait' ? null : 'wait')}><span>Waiting 48 hours</span><b>{ready ? `${ready} to decide` : held || 'None'}</b></button>{more === 'wait' && <Waits waits={waits} money={money} />}</section>}
        {then.length > 0 && <section><button type="button" aria-expanded={more === 'was'} onClick={() => setMore(more === 'was' ? null : 'was')}><span>Compared with {name}</span><b>{Math.abs(t.spent - spentThen) < 1 ? 'The same' : `${pounds(Math.abs(t.spent - spentThen))} ${t.spent > spentThen ? 'more' : 'less'}`}</b></button>
          {more === 'was' && <>{t.isNow && <p className="wk-quiet">{week || starts > 1 ? `Both over the first ${t.today} day${t.today === 1 ? '' : 's'}.` : `Both up to the ${format(new Date(), 'do')}.`}</p>}{[...new Set([...cats, ...was].filter(c => c.spent).map(c => c.name))].map(n => { const a = cats.find(c => c.name === n)?.spent || 0, b = was.find(c => c.name === n)?.spent || 0; return <div className="mo-row" key={n}><p>{n}<small>{pounds(b)} then, {pounds(a)} now</small></p><b>{Math.round(a - b) === 0 ? 'The same' : `${pounds(Math.abs(a - b))} ${a > b ? 'more' : 'less'}`}</b></div> })}</>}</section>}
      </div>
    </>
  )
}

export const Due = ({ c }) => <div className="mo-row"><p>{c.name}<small className={c.late ? 'mo-danger' : ''}>{when(c.date)}{c.least && c.amount ? ', at least' : ''}</small></p><b>{c.kind === 'in' ? '+' : ''}{c.amount ? exact(c.amount) : ''}</b></div>
