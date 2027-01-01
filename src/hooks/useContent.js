import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { CONTENT_PILLARS } from '../lib/constants'
import { useStored } from './useStored'

const DEFAULTS = ['var(--career)', 'var(--creative)', 'var(--wellness)', 'var(--personal)'], NOPE = "That didn't save. Check your connection and try again."
const must = ({ data, error }) => { if (error) throw new Error(NOPE); return data }

// Your ideas, topics and batches, and how many you want to post a week.
export function useContent(me) {
  const [data, setData] = useState(null), [failed, setFailed] = useState(false), kept = useStored(me, 'content')
  const load = useCallback(async () => {
    const mine = t => supabase.from(t).select('*').eq('user_id', me).order('created_at').then(must)
    try { const [ideas, topics, batches] = await Promise.all([mine('content_ideas'), mine('content_pillars'), mine('content_batches')]); return { ideas, batches, topics: topics.length ? topics : CONTENT_PILLARS.map((name, k) => ({ id: name, name, color: DEFAULTS[k % 4] })) } } catch { return null }
  }, [me])
  const refresh = useCallback(async () => { const got = await load(); if (got) setData(got); setFailed(!got) }, [load])
  useEffect(() => { let live = true; load().then(got => { if (!live) return; if (got) setData(got); setFailed(!got) }); return () => { live = false } }, [load])
  const act = useMemo(() => ({
    async add(rows) { const got = must(await supabase.from('content_ideas').insert(rows.map(r => ({ status: 'Idea', production_stage: 'Idea', ...r, user_id: me }))).select()); setData(d => ({ ...d, ideas: [...d.ideas, ...got] })); return got },
    async change(id, patch) { const [x] = must(await supabase.from('content_ideas').update(patch).eq('id', id).select()); if (!x) throw new Error(NOPE); setData(d => ({ ...d, ideas: d.ideas.map(i => (i.id === id ? x : i)) })); return x },
    async remove(id) { must(await supabase.from('content_ideas').delete().eq('id', id).select()); setData(d => ({ ...d, ideas: d.ideas.filter(i => i.id !== id) })) },
    async inspire(row) { return must(await supabase.from('content_inspiration').insert({ ...row, user_id: me }).select())[0] },
  }), [me])
  const s = kept.value?.[0] || {}
  return { data, failed: failed || kept.failed, refresh, act, loading: !data || kept.value === undefined, week: Number.isInteger(s.week) ? s.week : 2, person: s.person || '', saveWays: w => kept.save([w]) }
}
