// More phone alerts: how each other's day went, goals that have stopped moving,
// and money that needs logging or paying.
import { supabaseAdmin } from './db.js'
import { STALL_DAYS, getQuarterFromDate, stalledDays } from '../../src/lib/constants.js'
import { dayOf, each, londonDay, plus, s1, send, some, switchedOff, weekday } from './dayAlerts.js'

const ok = ({ data, error }) => { if (error) throw new Error(error.message); return data || [] }
const noon = day => new Date(`${day}T12:00:00Z`)

// Counts only, never names, and nothing marked private.
async function score(id, today) {
  const { habits } = await dayOf(id, today)
  const [todos, all, logs] = (await Promise.all([
    supabaseAdmin.from('daily_todos').select('complete, is_private, archived').eq('user_id', id).eq('date', today),
    supabaseAdmin.from('habits').select('id, is_private').eq('user_id', id),
    supabaseAdmin.from('habit_logs').select('habit_id').eq('user_id', id).eq('log_date', today),
  ])).map(ok)
  const shown = todos.filter(t => !t.is_private && !t.archived), open = new Set(all.filter(h => !h.is_private).map(h => h.id))
  const kept = new Set(logs.map(l => l.habit_id).filter(h => open.has(h))).size
  const done = shown.filter(t => t.complete).length + kept
  return { done, total: shown.length + kept + habits.filter(h => open.has(h.id)).length }
}

// Goes out only when both people have chosen to share with each other.
export async function runPartnerDay(today = londonDay()) {
  const [settings, partners, people] = (await Promise.all([
    supabaseAdmin.from('dashboard_layout').select('user_id, card_order').eq('view', 'alerts'),
    supabaseAdmin.from('accountability_partners').select('user_id, partner_id').eq('status', 'accepted'),
    supabaseAdmin.from('profiles').select('id, display_name, email'),
  ])).map(ok)
  const shares = Object.fromEntries(settings.map(s => [s.user_id, s.card_order?.[0]?.share || []]))
  const both = [...new Set(partners.map(p => [p.user_id, p.partner_id].sort().join()))].map(p => p.split(',')).filter(([a, b]) => shares[a]?.includes(b) && shares[b]?.includes(a))
  let sent = 0
  for (const pair of both) {
    try {
      const names = await Promise.all(pair.map(async id => {
        const p = people.find(x => x.id === id)
        if (p?.display_name) return p.display_name
        const { data } = await supabaseAdmin.auth.admin.getUserById(id)
        return data?.user?.user_metadata?.full_name?.trim().split(' ')[0] || p?.email?.split('@')[0] || 'Your partner'
      }))
      const scores = await Promise.all(pair.map(id => score(id, today)))
      for (const me of [0, 1]) {
        const them = 1 - me, theirs = scores[them], mine = scores[me]
        if ((!theirs.total && !mine.total) || (await switchedOff(pair[me])).includes('partner_day')) continue
        sent += await send(pair[me], 'partner_day', `${today}:${pair[them]}`, {
          title: theirs.total ? `${names[them]} did ${theirs.done} of ${theirs.total} today` : `${names[them]} had nothing planned today`,
          body: mine.total ? `You did ${mine.done} of ${mine.total}.` : 'You had nothing planned today.', link: `/partners/${pair[them]}`,
        })
      }
    } catch (e) { console.error('[partner_day]', e.message) }
  }
  return { sent }
}

// Thursdays. A goal comes up every other week, starting at three weeks still.
async function goals(id, today) {
  const now = noon(today)
  const mine = ok(await supabaseAdmin.from('goals').select('*').eq('user_id', id).eq('year', now.getFullYear()).eq('quarter', getQuarterFromDate(now)))
  if (!mine.length) return 0
  const steps = ok(await supabaseAdmin.from('milestones').select('goal_id, complete').eq('user_id', id).in('goal_id', mine.map(g => g.id)))
  const still = mine.map(g => {
    const own = steps.filter(m => m.goal_id === g.id), target = Number(g.metric_target ?? 0)
    const pct = g.tracking_type === 'metric' ? (target > 0 ? (Number(g.metric_current ?? 0) / target) * 100 : 0) : own.length ? (own.filter(m => m.complete).length / own.length) * 100 : 0
    const days = stalledDays(g, pct, now)
    return days == null ? null : { ...g, weeks: Math.floor(days / 7) }
  }).filter(g => g && (g.weeks - STALL_DAYS / 7) % 2 === 0)
  if (!still.length) return 0
  const [one] = still
  return send(id, 'goal_stalled', `phone:${today}`, {
    title: still.length === 1 ? `“${one.primary_goal}” hasn't moved in ${one.weeks} weeks` : `${still.length} goals haven't moved in a while`,
    body: still.length === 1 ? (one.minimum_action ? `Smallest step: ${one.minimum_action}` : 'What is one small step you can do this week?') : some(still, g => g.primary_goal), link: '/goals',
  })
}

// Three days without logging, then a week, then every two weeks.
async function spending(id, today) {
  const [last] = ok(await supabaseAdmin.from('variable_expenses').select('date').eq('user_id', id).order('date', { ascending: false }).limit(1))
  if (!last) return 0
  const days = Math.round((noon(today) - noon(last.date)) / 864e5)
  if (days !== 3 && days !== 7 && !(days > 0 && days % 14 === 0)) return 0
  return send(id, 'money_log', today, { title: 'Log your spending', body: `Nothing logged for ${s1(days, 'day')}.`, link: '/finance' })
}

export const runGoalsAndSpending = (today = londonDay()) => each('goals-spending', async (id, off) =>
  (weekday(today) === 3 && !off.includes('goal_stalled') ? await goals(id, today) : 0) + (off.includes('money_log') ? 0 : await spending(id, today)))

// Bills and debts with a day set in Finance: three days before, and on the day.
// On the first of the month, a minute to check balances. And anything whose 48
// hours are up. Amounts stay off the lock screen.
export const runPaymentsDue = (today = londonDay()) => each('money_due', async (id, off) => {
  let sent = 0
  if (!off.includes('money_due')) {
    const [debts, bills] = (await Promise.all([
      supabaseAdmin.from('debts').select('name, due_day, current_balance').eq('user_id', id).is('settled_at', null).not('due_day', 'is', null),
      supabaseAdmin.from('fixed_expenses').select('name, due_day').eq('user_id', id).not('due_day', 'is', null),
    ])).map(ok)
    const all = [...bills, ...debts.filter(d => Number(d.current_balance) > 0)]
    const on = day => all.filter(d => {
      const at = noon(day), end = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 0)).getUTCDate()
      return Math.min(d.due_day, end) === at.getUTCDate()
    })
    const now = on(today), soon = on(plus(today, 3)), names = list => some(list, d => d.name)
    if (now.length || soon.length) sent += await send(id, 'money_due', today, { title: now.length ? `Due today: ${names(now)}` : `Due in 3 days: ${names(soon)}`, body: now.length && soon.length ? `In 3 days: ${names(soon)}` : 'Check the money is there.', link: '/finance?tab=bills' })
  }
  if (!off.includes('money_wait')) {
    const waits = ok(await supabaseAdmin.from('money_waits').select('id, name').eq('user_id', id).is('outcome', null).lte('decide_at', new Date().toISOString()))
    for (const w of waits) sent += await send(id, 'money_wait', w.id, { title: `Still want it? ${w.name}`, body: 'Your 48 hours are up.', link: '/finance?wait=1' })
  }
  if (!off.includes('money_check') && today.endsWith('-01')) {
    const have = await Promise.all(['debts', 'savings_accounts', 'investments'].map(async t => ok(await supabaseAdmin.from(t).select('id').eq('user_id', id).limit(1)).length))
    if (have.some(Boolean)) sent += await send(id, 'money_check', today, { title: 'New month: are your balances still right?', body: 'It takes a minute.', link: '/finance?tab=debts&check=1' })
  }
  return sent
})
