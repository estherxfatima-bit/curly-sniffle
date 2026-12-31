// The sums behind Finance. Nothing here talks to the database, so every number
// can be checked on its own.
import { addDays, addMonths, differenceInCalendarDays, format, getDaysInMonth, parseISO, startOfWeek } from 'date-fns'
import { VARIABLE_CATS, matchCategoryRule, toMonthly } from './financeUtils.js'

export const day = d => format(d, 'yyyy-MM-dd')

// ── When a budget starts ──
// starts is 1 to 31, and 31 means the last day of any month. A budget that starts
// after the 15th is named after the month it mostly covers, so payday on
// 31 December begins January's.
const startIn = (y, m, starts) => new Date(y, m, Math.min(starts, getDaysInMonth(new Date(y, m, 1))))
export function monthOf(d, starts = 1) {
  const passed = d.getDate() >= startIn(d.getFullYear(), d.getMonth(), starts).getDate()
  return format(new Date(d.getFullYear(), d.getMonth() + (starts > 15 ? 1 : 0) - (passed ? 0 : 1), 1), 'yyyy-MM')
}
export function rangeOf(month, starts = 1) {
  const [y, m] = month.split('-').map(Number), n = m - 1 - (starts > 15 ? 1 : 0)
  const first = startIn(y, n, starts), last = addDays(startIn(y, n + 1, starts), -1)
  return { first, last, from: day(first), to: day(last), days: differenceInCalendarDays(last, first) + 1 }
}
// Monday to Sunday, for anyone who budgets by the week.
export function weekOf(d) { const first = startOfWeek(d, { weekStartsOn: 1 }), last = addDays(first, 6); return { first, last, from: day(first), to: day(last), days: 7 } }
// Limits are kept as monthly amounts, so a week's share is twelve months over fifty-two weeks.
// £30 a week is kept as £130 a month, and comes back as £30.
const tidy = n => (Math.abs(n - Math.round(n)) < .1 ? Math.round(n) : Math.round(n * 100) / 100)
export const toWeek = n => (n == null ? null : tidy((n * 12) / 52))
export const fromWeek = n => Math.round((n * 52 / 12) * 100) / 100
export const weekLimits = l => ({ total: toWeek(l.total), cats: Object.fromEntries(Object.entries(l.cats).map(([c, n]) => [c, toWeek(n)])) })
const within = r => v => v.date >= r.from && v.date <= r.to
export const startName = n => (n >= 31 ? 'the last day' : `the ${format(new Date(2026, 0, n), 'do')}`)
const sum = (list, get = x => x.amount) => list.reduce((s, x) => s + Number(get(x) || 0), 0)
export const pounds = (n, pence) => `${n < 0 ? '-' : ''}£${Math.abs(n).toLocaleString('en-GB', pence && Math.round(n * 100) % 100 ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : { maximumFractionDigits: 0 })}`
export const exact = n => pounds(n, true)
export const catOf = v => (v.category === 'Food' ? 'Groceries' : VARIABLE_CATS.includes(v.category) ? v.category : 'Other')
export const isPerson = d => d.category === 'A person' || d.category === 'Borrowing'
export const spending = list => list.filter(v => !v.is_transfer && Number(v.amount) > 0)

// "Coffee 3.50", "£12 lunch" or "Tesco 24.10 yesterday"
export function readLine(text, now = new Date()) {
  let s = text.trim(), date = now
  if (/\s+yesterday$/i.test(s)) { s = s.replace(/\s+yesterday$/i, ''); date = addDays(now, -1) }
  const num = '(\\d{1,3}(?:,\\d{3})+(?:\\.\\d{1,2})?|\\d+(?:\\.\\d{1,2})?)'
  const lead = s.match(new RegExp(`^£?\\s*${num}\\s+(.+)$`)), tail = s.match(new RegExp(`^(.+?)\\s+£?\\s*${num}$`)), alone = s.match(new RegExp(`^£?\\s*${num}$`))
  const first = alone || (s.startsWith('£') && lead) || (!tail && lead), m = first || tail
  if (!m) return { name: s, amount: null, date: day(date) }
  const amount = Number((first ? m[1] : m[2]).replace(/,/g, ''))
  return { name: (first ? m[2] : m[1])?.trim() || '', amount: amount > 0 ? amount : null, date: day(date) }
}

const WORDS = {
  Groceries: 'tesco|sainsbury|asda|aldi|lidl|morrisons|waitrose|co-?op|ocado|groceries|food shop|iceland',
  Household: 'household|cleaning|detergent|washing up|toilet roll|kitchen roll|bin bags|litter|cat food',
  'Eating out': 'coffee|lunch|dinner|breakfast|brunch|restaurant|cafe|café|pret|greggs|starbucks|costa|nando|mcdonald|pub|drinks|wagamama',
  Takeaway: 'takeaway|deliveroo|uber ?eats|just ?eat|pizza|domino',
  Travel: 'bus|train|tube|tfl|taxi|uber|bolt|petrol|parking|trainline|oyster|lime',
  Outings: 'cinema|ticket|gig|theatre|museum|bowling|club',
  Shopping: 'zara|asos|amazon|h&m|primark|clothes|shoes|trainers|vinted|shein|argos|ikea|uniqlo',
  'Personal Care': 'hair|hairdresser|nails|lashes|boots|superdrug|skincare|barber|braids|gym',
}
// What you called it before wins, then your own rules, then common words.
export function guessCategory(name, past = [], rules = []) {
  const n = name.trim().toLowerCase()
  if (!n) return 'Other'
  const same = past.find(v => v.name?.trim().toLowerCase() === n)
  if (same) return catOf(same)
  return matchCategoryRule(name, rules) || Object.entries(WORDS).find(([, w]) => new RegExp(`(^|[^a-z])(${w})(e?s)?($|[^a-z])`, 'i').test(n))?.[0] || 'Other'
}

// Things bought at least three times in the last sixty days, with the price paid most often.
export function usuals(list, now = new Date()) {
  const from = day(addDays(now, -60)), groups = {}
  for (const v of spending(list)) if (v.date >= from && v.name && !v.is_one_off) (groups[v.name.trim().toLowerCase()] ||= []).push(v)
  return Object.values(groups).filter(g => g.length >= 3).sort((a, b) => b.length - a.length).slice(0, 4).map(g => {
    const prices = {}
    g.forEach(v => { prices[v.amount] = (prices[v.amount] || 0) + 1 })
    const [price, times] = Object.entries(prices).sort((a, b) => b[1] - a[1])[0]
    return { name: g[0].name.trim(), category: catOf(g[0]), amount: times >= g.length / 2 ? Number(price) : null }
  })
}

export function limitsFor(budgets, month) {
  const own = budgets.filter(b => b.month_year === month), base = budgets.filter(b => b.month_year === 'default')
  const get = cat => Number((own.find(b => b.category === cat) || base.find(b => b.category === cat))?.amount || 0)
  return { total: get(null), cats: Object.fromEntries(VARIABLE_CATS.map(c => [c, get(c)])) }
}

// What there is to spend this month, and where that number comes from.
export function allowance({ limits, income, bills, debts, savings, taxRate, monthly }) {
  if (limits.total > 0) return { amount: limits.total, from: 'limit' }
  const cats = sum(Object.values(limits.cats), x => x)
  if (cats > 0) return { amount: cats, from: 'limits' }
  const comes = sum(income, i => toMonthly(Number(i.amount), i.frequency))
  if (!comes) return { amount: null, from: null }
  const tax = sum(income.filter(i => i.is_self_employed), i => toMonthly(Number(i.amount), i.frequency)) * taxRate
  return { amount: comes - tax - sum(bills) - (monthly ?? debtMinimum(debts)) - sum(savings, s => toMonthly(Number(s.amount), s.frequency)), from: 'income' }
}

export const monthTotals = (list, month, amount, starts = 1, now = new Date()) => totals(list, rangeOf(month, starts), amount, now)
export function totals(list, r, amount, now = new Date()) {
  const mine = spending(list).filter(within(r)), { days } = r, on = day(now)
  const isNow = on >= r.from && on <= r.to, today = isNow ? differenceInCalendarDays(now, r.first) + 1 : days, spent = sum(mine)
  const left = amount == null ? null : amount - spent, daysLeft = isNow ? days - today + 1 : 0
  // One-off costs don't set the pace, and neither does the first few days.
  const usual = sum(mine.filter(v => !v.is_one_off && v.date <= day(now))), pace = isNow && days > 7 && today >= 7 ? spent + (usual / today) * (days - today) : null
  return { mine, spent, left, days, today, daysLeft, isNow, aDay: left > 0 && daysLeft ? left / daysLeft : 0, finish: pace == null || amount == null ? null : pace - amount, allowed: amount > 0 ? amount / days : 0 }
}

export function byCategory(mine, limits) {
  return VARIABLE_CATS.map(name => {
    const items = mine.filter(v => catOf(v) === name && !v.is_one_off), spent = sum(items), limit = limits.cats[name]
    return { name, items, spent, limit, over: limit > 0 && spent > limit ? spent - limit : 0 }
  }).concat({ name: 'One-off costs', items: mine.filter(v => v.is_one_off), spent: sum(mine.filter(v => v.is_one_off)), limit: 0, over: 0 })
    .filter(c => c.spent || c.limit).sort((a, b) => b.over - a.over || b.spent - a.spent)
}

export const byDay = (list, month, starts = 1, now = new Date()) => byDayIn(list, rangeOf(month, starts), now)
// Every Monday to Sunday that touches a month, with what went in each.
export function weeksOf(list, r, now = new Date()) {
  const out = []
  for (let d = weekOf(r.first).first; d <= r.last; d = addDays(d, 7)) { const w = weekOf(d); if (w.from <= day(now)) out.push({ ...w, ...totals(list, w, null, now) }) }
  return out.reverse()
}
// Some things, like a haircut, aren't part of the everyday budget. They come out
// of what's left over each month. outside is the categories someone keeps that way;
// once they've chosen any, their one-offs count that way too.
export const isOutside = (v, outside = []) => outside.length > 0 && (!!v.is_one_off || outside.includes(catOf(v)))
export const withoutOutside = (limits, outside = []) => ({ ...limits, cats: Object.fromEntries(Object.entries(limits.cats).map(([c, n]) => [c, outside.includes(c) ? 0 : n])) })
// How a budget is going: over, nearly gone, going faster than the days are, or fine.
// A budget can't have more left than there is altogether, whatever it was spent on.
export function budgetState({ spent, limit }, { isNow, today, days, left: overall }) {
  const used = spent / limit, gone = isNow ? today / days : 1
  if (Math.round(spent) > Math.round(limit)) return { id: 'over', says: `${pounds(spent - limit)} over` }
  const left = `${pounds(limit - spent)} left`
  if (!isNow) return { id: 'fine', says: left }
  if (overall != null && Math.round(overall) < Math.round(limit - spent)) return overall >= .5 ? { id: 'near', says: `${pounds(overall)} left`, note: 'That’s all you have left overall' } : { id: 'near', says: 'Nothing left', note: 'Other spending used it' }
  return used >= .85 ? { id: 'near', says: left, note: 'Nearly gone' } : used >= .4 && used > gone + .2 ? { id: 'near', says: left, note: 'Going fast' } : { id: 'fine', says: left, note: spent ? 'On track' : '' }
}
export function byDayIn(list, { first, last }, now = new Date()) {
  const all = spending(list), weeks = []
  for (let d = first; d <= last; d = addDays(d, 1)) {
    const key = day(d), items = all.filter(v => v.date === key), wk = day(startOfWeek(d, { weekStartsOn: 1 }))
    if (weeks.at(-1)?.id !== wk) weeks.push({ id: wk, days: [] })
    weeks.at(-1).days.push({ key, date: d, items, spent: sum(items), ahead: key > day(now) })
  }
  weeks.forEach(w => { w.spent = sum(w.days, d => d.spent) })
  const past = weeks.flatMap(w => w.days).filter(d => !d.ahead)
  const from = day(startOfWeek(now, { weekStartsOn: 1 }))
  return {
    weeks, usual: past.length ? sum(past, d => sum(d.items.filter(v => !v.is_one_off))) / past.length : 0,
    today: sum(all.filter(v => v.date === day(now))), week: sum(all.filter(v => v.date >= from && v.date <= day(now))),
  }
}

// ── Debts ──
const rate = d => (Number(d.interest_rate) > 0 && !isPerson(d) ? (1 + Number(d.interest_rate) / 100) ** (1 / 12) - 1 : 0) // APR to a month
export const interestThisMonth = d => Number(d.current_balance) * rate(d)
export const openDebts = debts => debts.filter(d => !d.settled_at && Number(d.current_balance) > 0)
// The least to pay each month. Money owed to a person is spread up to the day it's due back.
export function minimumFor(d, now = new Date()) {
  if (Number(d.minimum_payment) > 0) return Math.min(Number(d.minimum_payment), Number(d.current_balance))
  if (isPerson(d) && d.target_payoff_date) return Number(d.current_balance) / Math.max(1, Math.ceil(differenceInCalendarDays(parseISO(d.target_payoff_date), now) / 30.44))
  return 0
}
export const debtMinimum = debts => sum(openDebts(debts), d => minimumFor(d))
export const needsRate = d => d.interest_rate == null && !isPerson(d)

// Month by month: interest is added, the least is paid on each, and whatever's
// left goes to one debt at a time. months is null when it would never clear.
export function payOff(debts, monthly, order = 'interest', now = new Date()) {
  const list = openDebts(debts).map(d => ({ id: d.id, owe: Number(d.current_balance), r: rate(d), least: minimumFor(d, now) }))
  const next = () => list.filter(d => d.owe > 0.005).sort((a, b) => (order === 'smallest' ? a.owe - b.owe : b.r - a.r || a.owe - b.owe))
  const first = next()[0]?.id, clear = {}
  let months = 0, interest = 0
  while (next().length && months < 600) {
    months++
    list.forEach(d => { const i = d.owe * d.r; d.owe += i; interest += i })
    let left = monthly
    const pay = (d, most) => { const p = Math.max(0, Math.min(d.owe, most, left)); d.owe -= p; left -= p }
    next().forEach(d => pay(d, d.least)); next().forEach(d => pay(d, Infinity))
    list.forEach(d => { if (d.owe <= 0.005 && !clear[d.id]) clear[d.id] = months })
  }
  const done = !next().length
  return { months: done ? months : null, interest: done ? interest : null, clear, first, date: done && months ? addMonths(now, months) : null }
}

// ── Coming up ──
export function nextOn(dueDay, now = new Date()) {
  const at = m => new Date(m.getFullYear(), m.getMonth(), Math.min(dueDay, getDaysInMonth(m)))
  const here = at(now)
  return day(here) >= day(now) ? here : at(addMonths(new Date(now.getFullYear(), now.getMonth(), 1), 1))
}
export function comingUp({ bills, debts, owed }, now = new Date()) {
  const today = day(now)
  return [
    ...bills.filter(b => b.due_day).map(b => ({ id: b.id, kind: 'bill', name: b.name, amount: Number(b.amount), date: nextOn(b.due_day, now) })),
    ...openDebts(debts).filter(d => d.due_day).map(d => ({ id: d.id, kind: 'debt', name: d.name, amount: minimumFor(d, now), date: nextOn(d.due_day, now), least: true })),
    ...openDebts(debts).filter(d => !d.due_day && isPerson(d) && d.target_payoff_date).map(d => ({ id: d.id, kind: 'debt', name: `Pay back ${d.name}`, amount: Number(d.current_balance), date: parseISO(d.target_payoff_date), late: d.target_payoff_date < today })),
    ...owed.filter(o => !o.settled && o.expected_date).map(o => ({ id: o.id, kind: 'in', name: `${o.person} owes you`, amount: Number(o.amount) - Number(o.amount_paid || 0), date: parseISO(o.expected_date), late: o.expected_date < today })),
  ].filter(x => differenceInCalendarDays(x.date, now) <= 31).sort((a, b) => a.date - b.date)
}
export function when(date, now = new Date()) {
  const n = differenceInCalendarDays(date, now)
  return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n < 0 ? `${format(date, 'd MMMM')}, ${-n} day${n === -1 ? '' : 's'} late` : `${format(date, 'EEEE d MMMM')}${n < 8 ? `, in ${n} days` : ''}`
}

// ── The one thing worth knowing ──
const DAYS = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays']
export function insight(list, month, limits, starts = 1, now = new Date()) {
  const r = rangeOf(month, starts), by = differenceInCalendarDays(now, r.first) + 1
  if (month !== monthOf(now, starts) || by < 5) return null
  const mine = byCategory(spending(list).filter(v => within(r)(v) && v.date <= day(now)), limits).filter(c => c.name !== 'One-off costs')
  const before = [1, 2, 3].map(n => rangeOf(monthOf(addMonths(parseISO(`${month}-01`), -n)), starts)).map(m => ({ upTo: day(addDays(m.first, by - 1)), list: spending(list).filter(v => within(m)(v) && !v.is_one_off) })).filter(m => m.list.length >= 5)
  const picks = mine.filter(c => c.items.length >= 3).map(c => {
    const usual = before.length ? sum(before, m => sum(m.list.filter(v => catOf(v) === c.name && v.date <= m.upTo))) / before.length : null
    const pace = c.limit ? (c.spent / by) * r.days - c.limit : 0
    return { ...c, usual, more: usual == null ? null : c.spent - usual, by: Math.max(c.over, usual == null ? 0 : c.spent - usual, pace) }
  }).filter(c => c.by >= 10).sort((a, b) => b.by - a.by)
  const top = picks[0]
  if (!top) return null
  const on = Array(7).fill(0)
  top.items.forEach(v => { on[parseISO(v.date).getDay()] += Number(v.amount) })
  const best = on.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, 2), share = sum(best, x => x[0]) / top.spent
  const weeks = by / 7, each = top.spent / top.items.length, often = top.items.length / weeks, fewer = often >= 3 ? 2 : 1
  return { ...top, times: top.items.length, each, days: top.items.length >= 5 && share >= 0.6 ? (best[0][0] / top.spent >= 0.6 ? DAYS[best[0][1]] : `${DAYS[best[0][1]]} and ${DAYS[best[1][1]]}`) : '', fewer, frees: Math.min(each * fewer * (52 / 12), top.spent) }
}

// How much a month gets something to its target by its date.
export function perMonth(gap, date, now = new Date()) {
  if (!date || gap <= 0) return null
  const months = Math.max(1, Math.ceil(differenceInCalendarDays(parseISO(date), now) / 30.44))
  return gap / months
}

// ── Bringing in a bank file ──
const CARD_PAYMENT_RE = /\b(credit card (payment|bill)|card repayment)\b/

// Paying off your own card or moving money to your own account or pot isn't
// spending. Money to a named person might be, so that's never assumed.
export function isOwnMove(text, accounts = [], from = '', me = '') {
  const t = text.toLowerCase(), first = me.trim().toLowerCase().split(/\s+/)[0]
  if (first && new RegExp(`^(to |from |mr |mrs |ms |miss )?${first.replace(/[^a-z' -]/g, '.')}( [a-z'-]+){1,2}$`).test(t.trim())) return true // sent to yourself at another bank
  if (CARD_PAYMENT_RE.test(t) || /\b(payment received|payment,? thank you|to (a |your |my )?(savings|pot)|pot transfer|round ?up|top[- ]?up (to|from) pot|internal transfer|own account)\b/.test(t)) return true
  return accounts.some(a => a.name && a.name !== from && a.name.trim().length >= 4 && t.includes(a.name.trim().toLowerCase()))
}

// A line in a bank file that's already covered by one of your bills, at your
// share or the whole amount, so it isn't counted a second time.
const PLAIN = ['insurance', 'subscription', 'electricity', 'water', 'phone', 'mobile', 'lessons', 'driving', 'monthly', 'contribution', 'payment', 'broadband', 'internet']
export function billFor(text, amount, bills = []) {
  const t = text.toLowerCase()
  return bills.find(b => {
    const near = [1, 2].some(n => Math.abs(amount - Number(b.amount) * n) <= Number(b.amount) * n * 0.1)
    return near && b.name.toLowerCase().split(/[^a-z0-9]+/).some(w => w.length >= 5 && !PLAIN.includes(w) && t.includes(w))
  }) || null
}

// A payment that's actually paying off a debt, so it should reduce that
// debt's balance instead of landing in a spending category. Matched by the
// debt's own name if it's mentioned, or — when there's only one open debt —
// by the generic "credit card payment" wording a bank statement uses.
export function debtFor(text, debts = []) {
  const open = debts.filter(d => !d.settled_at), t = text.toLowerCase()
  const named = open.find(d => d.name && d.name.toLowerCase().split(/[^a-z0-9]+/).some(w => w.length >= 4 && t.includes(w)))
  if (named) return named
  if (open.length === 1 && CARD_PAYMENT_RE.test(t)) return open[0]
  return null
}

// What you had at the end of each day it changed, ending with today.
export function history(entries, key, now) {
  const days = {}
  for (const e of [...entries].sort((a, b) => (a.date + a.created_at < b.date + b.created_at ? -1 : 1))) days[e.date] = Number(e[key])
  return Object.entries({ ...days, [day(new Date())]: now }).sort(([a], [b]) => (a < b ? -1 : 1)).map(([date, value]) => ({ date, value }))
}

// Where a month's income goes. rest is what's left, or less than nothing.
export function monthPlan({ income, bills, debts, savings, taxRate, monthly, spend }) {
  const comes = sum(income, i => toMonthly(Number(i.amount), i.frequency))
  const tax = sum(income.filter(i => i.is_self_employed), i => toMonthly(Number(i.amount), i.frequency)) * taxRate
  const parts = [['bills', 'Bills', sum(bills)], ['spend', 'Spending', spend || 0], ['save', 'Savings', sum(savings, s => toMonthly(Number(s.amount), s.frequency)) + tax], ['debt', 'Debts', openDebts(debts).length ? monthly : 0]].filter(p => p[2] > 0).map(([id, name, amount]) => ({ id, name, amount }))
  return { comes, parts, tax, rest: comes - sum(parts) }
}
