import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

// The database hands over a thousand rows at a time, so each list is read in pages.
async function all(table, cols, userId, order, extra = q => q) {
  const rows = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await extra(supabase.from(table).select(cols).eq('user_id', userId)).order(order).order('id').range(from, from + 999)
    if (error) throw new Error(error.message)
    rows.push(...data)
    if (data.length < 1000) return rows
  }
}

// Everything you've logged that Insights looks back on. Only ever your own.
export function useInsights(userId) {
  const [data, setData] = useState(null), [failed, setFailed] = useState(false)
  const load = useCallback(async () => {
    try {
      const [todos, weekly, habits, logs, moods, workouts, goals, milestones, metrics, spent, budgets, kept] = await Promise.all([
        all('daily_todos', 'id, date, complete, category, goal_id, weekly_task_ref_id', userId, 'date', q => q.eq('complete', true)), all('weekly_tasks', 'id, week_start, complete, goal_id', userId, 'week_start', q => q.eq('complete', true)),
        all('habits', 'id, name, emoji, resting, created_at', userId, 'created_at'), all('habit_logs', 'id, habit_id, log_date', userId, 'log_date'), all('mood_logs', 'id, mood_score, log_date', userId, 'log_date'), all('workout_logs', 'id, log_date, planned', userId, 'log_date', q => q.eq('planned', false)),
        all('goals', '*', userId, 'created_at'), all('milestones', 'id, goal_id, complete, completed_on', userId, 'id'), all('goal_metrics', 'id, goal_id, recorded_at', userId, 'recorded_at'),
        all('variable_expenses', '*', userId, 'date'), all('budgets', '*', userId, 'created_at'), supabase.from('dashboard_layout').select('card_order').eq('user_id', userId).eq('view', 'money').maybeSingle(),
      ])
      if (kept.error) throw new Error(kept.error.message)
      const mine = kept.data?.card_order?.[0] || {}
      return { todos, weekly, habits, logs, moods, workouts, goals, milestones, metrics, spent, budgets, money: { starts: Number(mine.starts) || 1, outside: mine.outside || [], week: mine.by === 'week' } }
    } catch (e) { console.error('[insights]', e.message); return null }
  }, [userId])
  const refresh = useCallback(async () => { const got = await load(); if (got) setData(got); setFailed(!got) }, [load])
  useEffect(() => {
    let live = true
    load().then(got => { if (live) { if (got) setData(got); setFailed(!got) } })
    return () => { live = false }
  }, [load])
  return { data, failed, refresh }
}
