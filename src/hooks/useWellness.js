import { useCallback, useEffect, useMemo, useState } from 'react'
import { subDays } from 'date-fns'
import { supabase } from '../lib/supabase'
import { iso } from '../lib/wellness'

const NOPE = "That didn't save. Check your connection and try again."
const must = ({ data, error }) => { if (error) throw new Error(NOPE); return data }

// The last sixty days of check-ins and movement, and every routine.
export function useWellness(user) {
  const me = user.id, [data, setData] = useState(null), [failed, setFailed] = useState(false)
  const load = useCallback(async () => {
    const from = iso(subDays(new Date(), 60)), mine = t => supabase.from(t).select('*').eq('user_id', me)
    try {
      const [moods, logs, moves, routines, looks] = await Promise.all([mine('mood_logs').gte('log_date', from).then(must), mine('wellness_logs').gte('log_date', from).then(must), mine('workout_logs').order('log_date', { ascending: false }).then(must), mine('wellness_routines').order('created_at').then(must), mine('wellness_looks').order('created_at').then(must)])
      return { moods, logs, moves, routines, looks }
    } catch (e) { console.error('[wellness]', e.message); return null }
  }, [me])
  const refresh = useCallback(async () => { const got = await load(); if (got) setData(got); setFailed(!got) }, [load])
  useEffect(() => { let live = true; load().then(got => { if (live) { if (got) setData(got); setFailed(!got) } }); return () => { live = false } }, [load])
  const acts = useMemo(() => {
    const swap = (key, x, same) => setData(d => ({ ...d, [key]: [...d[key].filter(y => !same(y)), x] }))
    return {
      async mood(day, mood_score) { const [x] = must(await supabase.from('mood_logs').upsert({ user_id: me, log_date: day, mood_score }, { onConflict: 'user_id,log_date' }).select()); swap('moods', x, y => y.log_date === day) },
      async log(day, patch) { const [x] = must(await supabase.from('wellness_logs').upsert({ user_id: me, log_date: day, ...patch }, { onConflict: 'user_id,log_date' }).select()); swap('logs', x, y => y.log_date === day) },
      async routine(row, id) { const [x] = must(id ? await supabase.from('wellness_routines').update(row).eq('id', id).select() : await supabase.from('wellness_routines').insert({ ...row, user_id: me }).select()); if (!x) throw new Error(NOPE); swap('routines', x, y => y.id === x.id); return x },
      async removeRoutine(id) { must(await supabase.from('wellness_routines').delete().eq('id', id).select()); setData(d => ({ ...d, routines: d.routines.filter(r => r.id !== id) })) },
      async look(row, id) { const [x] = must(id ? await supabase.from('wellness_looks').update(row).eq('id', id).select() : await supabase.from('wellness_looks').insert({ ...row, user_id: me }).select()); if (!x) throw new Error(NOPE); swap('looks', x, y => y.id === x.id); return x },
      async removeLook(id) { must(await supabase.from('wellness_looks').delete().eq('id', id).select()); setData(d => ({ ...d, looks: d.looks.filter(l => l.id !== id) })) },
      async move(row, id) { const [x] = must(id ? await supabase.from('workout_logs').update(row).eq('id', id).select() : await supabase.from('workout_logs').insert({ ...row, user_id: me }).select()); if (!x) throw new Error(NOPE); swap('moves', x, y => y.id === x.id) },
      async removeMove(id) { must(await supabase.from('workout_logs').delete().eq('id', id).select()); setData(d => ({ ...d, moves: d.moves.filter(m => m.id !== id) })) },
    }
  }, [me])
  return { data, failed, refresh, ...acts }
}
