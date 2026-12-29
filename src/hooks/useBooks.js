import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { fillIn } from '../lib/openLibrary'

const NOPE = 'That didn’t save. Check your connection and try again.'
const must = ({ data, error }) => { if (error) throw new Error(NOPE); return data }
const KEYS = ['cover_url', 'pages', 'about', 'genres'], KEY = 'lifeos-books-looked', WEEK = 6048e5
// Books that had nothing to find aren't asked about again for a week.
const looked = (() => { try { return JSON.parse(localStorage.getItem(KEY)) || {} } catch { return {} } })()
const remember = id => { looked[id] = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(looked)) } catch { /* private window */ } }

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

  // Quietly look up what's missing, one book at a time, and never over something you've typed.
  const latest = useRef(books), going = useRef(false)
  useEffect(() => { latest.current = books }, [books])
  useEffect(() => {
    if (going.current || !books) return
    const next = () => latest.current.find(b => !(Date.now() - looked[b.id] < WEEK) && KEYS.some(k => b[k] == null)), first = next()
    if (!first) return
    going.current = true
    ;(async () => {
      for (let b = first; b; b = next()) {
        remember(b.id)
        const got = await fillIn(b), now = latest.current.find(x => x.id === b.id), patch = now && Object.fromEntries(KEYS.filter(k => got[k] != null && now[k] == null).map(k => [k, got[k]]))
        if (patch && Object.keys(patch).length) await acts.change(b.id, patch).catch(() => {})
      }
      going.current = false
    })()
  }, [books, acts])

  return { books, failed, refresh, ...acts }
}
