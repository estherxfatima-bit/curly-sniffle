import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

// Each person's own arrangement of widgets for one page. order is undefined
// while loading and null if they haven't changed anything yet.
export function useWidgetLayout(userId, view) {
  const [state, setState] = useState({ view: null, order: undefined })
  useEffect(() => {
    let live = true
    supabase.from('dashboard_layout').select('card_order').eq('user_id', userId).eq('view', view).maybeSingle()
      .then(({ data }) => { if (live) setState({ view, order: data?.card_order || null }) })
    return () => { live = false }
  }, [userId, view])

  const save = useCallback(async order => {
    setState({ view, order })
    const { error } = order
      ? await supabase.from('dashboard_layout').upsert({ user_id: userId, view, card_order: order }, { onConflict: 'user_id,view' })
      : await supabase.from('dashboard_layout').delete().eq('user_id', userId).eq('view', view)
    return error
  }, [userId, view])

  return { order: state.view === view ? state.order : undefined, save }
}
