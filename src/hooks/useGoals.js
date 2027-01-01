import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const TABLES = { goals: 'created_at', milestones: 'sort_order', milestone_tasks: 'sort_order', quarterly_wins: 'created_at' }
const NOPE = "That didn't save. Check your connection and try again."

// Goals, their milestones and steps, and wins. A change only shows once it's saved.
export function useGoals(userId) {
  const [data, setData] = useState(null)
  const [failed, setFailed] = useState(false)
  const load = useCallback(async () => {
    const got = await Promise.all(Object.entries(TABLES).map(([t, o]) => supabase.from(t).select('*').eq('user_id', userId).order(o)))
    return got.some(r => r.error) ? null : { goals: got[0].data, milestones: got[1].data, steps: got[2].data, wins: got[3].data }
  }, [userId])
  const refresh = useCallback(async () => { const got = await load(); if (got) setData(got); setFailed(!got) }, [load])
  useEffect(() => { let live = true; load().then(got => { if (live) { if (got) setData(got); setFailed(!got) } }); return () => { live = false } }, [load])

  useEffect(() => { window.addEventListener('goals:refresh', refresh); return () => window.removeEventListener('goals:refresh', refresh) }, [refresh]) // the assistant can tick one

  const KEY = { goals: 'goals', milestones: 'milestones', milestone_tasks: 'steps', quarterly_wins: 'wins' }
  const edit = (table, work) => setData(d => ({ ...d, [KEY[table]]: work(d[KEY[table]]) }))
  const add = useCallback(async (table, row) => {
    const { data: made, error } = await supabase.from(table).insert({ user_id: userId, ...row }).select().single()
    if (error) throw new Error(NOPE)
    edit(table, l => [...l, made]); return made
  }, [userId]) // eslint-disable-line react-hooks/exhaustive-deps
  const change = useCallback(async (table, id, patch) => {
    const { data: row, error } = await supabase.from(table).update(patch).eq('id', id).eq('user_id', userId).select().single()
    if (error) throw new Error(NOPE)
    edit(table, l => l.map(x => (x.id === id ? row : x))); return row
  }, [userId]) // eslint-disable-line react-hooks/exhaustive-deps
  const remove = useCallback(async (table, id) => {
    const { error } = await supabase.from(table).delete().eq('id', id).eq('user_id', userId)
    if (error) throw new Error("That didn't delete. Check your connection and try again.")
    edit(table, l => l.filter(x => x.id !== id))
  }, [userId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Ticking something moves its goal on, so "hasn't moved" starts again.
  const moved = useCallback(goalId => change('goals', goalId, { last_progress_at: new Date().toISOString() }).catch(() => {}), [change])
  const tick = useCallback(async (table, row, goalId) => { await change(table, row.id, { complete: !row.complete }); if (!row.complete && goalId) await moved(goalId) }, [change, moved])
  const put = useCallback(goal => edit('goals', l => (l.some(g => g.id === goal.id) ? l.map(g => (g.id === goal.id ? goal : g)) : [...l, goal])), []) // eslint-disable-line react-hooks/exhaustive-deps
  return { data, failed, refresh, add, change, remove, tick, moved, put }
}
