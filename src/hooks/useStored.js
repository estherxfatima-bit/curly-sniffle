import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

// A small list kept for one person, such as a board's notes or folder covers.
// value is undefined while loading. If loading fails, failed is set and value
// stays undefined, so an empty list can never be saved over the real one.
export function useStored(userId, view) {
  const [held, setHeld] = useState({ view: null })
  const load = useCallback(async () => {
    const { data, error } = await supabase.from('dashboard_layout').select('card_order').eq('user_id', userId).eq('view', view).maybeSingle()
    return error ? { view, failed: true } : { view, value: data?.card_order || [] }
  }, [userId, view])
  useEffect(() => {
    let live = true
    load().then(h => { if (live) setHeld(h) })
    return () => { live = false }
  }, [load])
  const save = useCallback(async value => {
    const { error } = await supabase.from('dashboard_layout').upsert({ user_id: userId, view, card_order: value }, { onConflict: 'user_id,view' })
    if (error) throw new Error("That didn't save. Check your connection and try again.")
    setHeld({ view, value })
  }, [userId, view])
  const now = held.view === view ? held : {}
  return { value: now.value, failed: !!now.failed, save, load }
}
