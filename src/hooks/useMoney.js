import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { day } from '../lib/money'

const TABLES = {
  income_sources: 'created_at', fixed_expenses: 'created_at', variable_expenses: '-date', savings_allocations: 'created_at', budgets: 'created_at',
  debts: 'created_at', debt_repayments: '-date', savings_accounts: 'created_at', savings_transactions: '-date', investments: 'created_at', investment_transactions: '-date',
  money_owed: '-date', expense_category_rules: 'created_at', money_waits: 'created_at', goals: 'created_at', net_worth_entries: '-date',
}
const NOPE = "That didn't save. Check your connection and try again."

// Spending can run past the 1,000 rows one request returns, so it's read in pages.
async function all(table, userId) {
  const order = TABLES[table], col = order.replace('-', ''), rows = []
  for (let from = 0; ; from += 1000) {
    let ask = supabase.from(table).select('*').eq('user_id', userId)
    if (table === 'goals') ask = ask.or('debt_id.not.is.null,savings_account_id.not.is.null,investment_id.not.is.null')
    const { data, error } = await ask.order(col, { ascending: col === order }).order('id').range(from, from + 999)
    if (error) throw new Error(error.message)
    rows.push(...data)
    if (data.length < 1000) return rows
  }
}

// Everything on the Finance page. A write only shows once the database has it.
export function useMoney(userId) {
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState(false)
  const load = useCallback(async () => {
    const names = Object.keys(TABLES)
    try {
      const [lists, prefs] = await Promise.all([Promise.all(names.map(t => all(t, userId))), supabase.from('user_preferences').select('tax_rate').eq('user_id', userId).maybeSingle()])
      if (prefs.error) throw new Error(prefs.error.message)
      return { ...Object.fromEntries(names.map((t, i) => [t, lists[i]])), taxRate: Number(prefs.data?.tax_rate ?? 0.25) }
    } catch (e) { console.error('[money]', e.message); return null }
  }, [userId])
  const refresh = useCallback(async () => { const got = await load(); if (got) setData(got); setFailed(!got) }, [load])
  useEffect(() => {
    let live = true
    load().then(got => { if (live) { if (got) setData(got); setFailed(!got) } })
    return () => { live = false }
  }, [load])

  const edit = (table, work) => setData(d => ({ ...d, [table]: work(d[table]) }))
  const add = useCallback(async (table, row) => {
    const { data: made, error } = await supabase.from(table).insert({ user_id: userId, ...row }).select().single()
    if (error) throw new Error(NOPE)
    edit(table, l => (TABLES[table][0] === '-' ? [made, ...l].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)) : [...l, made]))
    return made
  }, [userId])
  const change = useCallback(async (table, id, patch) => {
    const { data: row, error } = await supabase.from(table).update(patch).eq('id', id).eq('user_id', userId).select().single()
    if (error) throw new Error(NOPE)
    edit(table, l => l.map(x => (x.id === id ? row : x)))
    // The goal that follows this has just moved too.
    if (['debts', 'savings_accounts', 'investments'].includes(table)) all('goals', userId).then(goals => setData(d => ({ ...d, goals })), () => {})
    return row
  }, [userId])
  const remove = useCallback(async (table, id) => {
    const { error } = await supabase.from(table).delete().eq('id', id).eq('user_id', userId)
    if (error) throw new Error("That didn't delete. Check your connection and try again.")
    edit(table, l => l.filter(x => x.id !== id))
  }, [userId])
  const setTaxRate = useCallback(async rate => {
    const { error } = await supabase.from('user_preferences').upsert({ user_id: userId, tax_rate: rate, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
    if (error) throw new Error(NOPE)
    setData(d => ({ ...d, taxRate: rate }))
  }, [userId])

  // Keeps one line a day of what you have and owe, for the change over time.
  const snapshot = useCallback(async () => {
    const [s, i, d] = await Promise.all([['savings_accounts', 'current_balance'], ['investments', 'current_value'], ['debts', 'current_balance, settled_at']].map(([t, c]) => supabase.from(t).select(c).eq('user_id', userId)))
    if (s.error || i.error || d.error) return
    const sum = (l, k) => l.reduce((n, x) => n + Number(x[k] || 0), 0)
    const row = { date: day(new Date()), total_savings: sum(s.data, 'current_balance'), total_investments: sum(i.data, 'current_value'), total_debt: sum(d.data.filter(x => !x.settled_at), 'current_balance') }
    await add('net_worth_entries', { ...row, net_worth: row.total_savings + row.total_investments - row.total_debt }).catch(() => {})
  }, [userId, add])

  const now = () => new Date().toISOString()
  const setDebt = useCallback(async (debt, owe) => { await change('debts', debt.id, { current_balance: owe, settled_at: owe <= 0 ? now() : null, updated_at: now() }); await snapshot() }, [change, snapshot])
  const pay = useCallback(async (debt, amount, date) => {
    const paid = Math.min(amount, Number(debt.current_balance)), row = await add('debt_repayments', { debt_id: debt.id, amount: paid, date })
    try { await setDebt(debt, Math.round((Number(debt.current_balance) - paid) * 100) / 100) } catch (e) { await remove('debt_repayments', row.id).catch(() => {}); throw e }
  }, [add, remove, setDebt])
  const unpay = useCallback(async (debt, payment) => { await setDebt(debt, Number(debt.current_balance) + Number(payment.amount)); await remove('debt_repayments', payment.id) }, [setDebt, remove])

  // kind is savings or investments. move is what goes in, or out when it's negative.
  const PLACE = { savings: ['savings_accounts', 'savings_transactions', 'account_id', 'current_balance'], investments: ['investments', 'investment_transactions', 'investment_id', 'current_value'] }
  const move = useCallback(async (kind, item, by, note = null, date = day(new Date())) => {
    if (!by) return
    const [table, log, key, field] = PLACE[kind]
    const row = await add(log, { [key]: item.id, type: by > 0 ? 'contribution' : 'withdrawal', amount: Math.abs(by), date, note, status: 'confirmed' })
    try { await change(table, item.id, { [field]: Math.round((Number(item[field]) + by) * 100) / 100, updated_at: now() }) } catch (e) { await remove(log, row.id).catch(() => {}); throw e }
    await snapshot()
  }, [add, change, remove, snapshot]) // eslint-disable-line react-hooks/exhaustive-deps
  // Older entries that were waiting for a yes.
  const settle = useCallback(async (kind, item, txn, came) => {
    const [table, log, , field] = PLACE[kind]
    if (!came) return remove(log, txn.id)
    await change(table, item.id, { [field]: Number(item[field]) + (txn.type === 'withdrawal' ? -1 : 1) * Number(txn.amount), updated_at: now() })
    await change(log, txn.id, { status: 'confirmed', updated_at: now() }); await snapshot()
  }, [change, remove, snapshot]) // eslint-disable-line react-hooks/exhaustive-deps

  return { data, failed, refresh, add, change, remove, setTaxRate, snapshot, setDebt, pay, unpay, move, settle }
}
