import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { fillIn } from '../lib/openLibrary'

const NOPE = 'That didn’t save. Check your connection and try again.'
const must = ({ data, error }) => { if (error) throw new Error(NOPE); return data }
const looked = new Set() // once a visit is enough

export function useBooks(user) {
  const me = user.id, [books, setBooks] = useState(null), [failed, setFailed] = useState(false)
  const load = useCallback(async () => { const { data, error } = await supabase.from('books').select('*').eq('user_id', me).order('created_at', { ascending: false }); return error ? null : data || [] }, [me])
  const refresh = useCallback(async () => { const got = await load(); if (got) setBooks(got); setFailed(!got) }, [load])
  useEffect(() => { let live = true; load().then(got => { if (live) { if (got) setBooks(got); setFailed(!got) } }); return () => { live = false } }, [load])

  const acts = useMemo(() => ({
    async change(id, patch) { const [x] = must(await supabase.from('books').update(patch).eq('id', id).select()); if (!x) throw new Error(NOPE); setBooks(l => l.map(b => (b.id === id ? x : b))); return x },
    async add(row) { const [x] = must(await supabase.from('books').insert({ ...row, user_id: me }).select()); if (!x) throw new Error(NOPE); setBooks(l => [x, ...l]); return x },
    async remove(id) { must(await supabase.from('books').delete().eq('id', id).select()); setBooks(l => l.filter(b => b.id !== id)) },
  }), [me])

  // Quietly look up covers that are missing, and how long the book you're reading is.
  useEffect(() => {
    const gaps = (books || []).filter(b => !looked.has(b.id) && (!b.cover_url || (b.status === 'reading' && !b.pages)))
    if (!gaps.length) return
    gaps.forEach(b => looked.add(b.id))
    ;(async () => {
      for (const b of gaps) {
        const got = await fillIn(b), patch = { ...(!b.cover_url && got.cover_url ? { cover_url: got.cover_url } : {}), ...(!b.pages && got.pages ? { pages: got.pages } : {}) }
        if (Object.keys(patch).length) await acts.change(b.id, patch).catch(() => looked.delete(b.id))
      }
    })()
  }, [books, acts])

  return { books, failed, refresh, ...acts }
}
