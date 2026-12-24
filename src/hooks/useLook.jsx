import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { lookBy, lookVars } from '../lib/looks'
import { useAuth } from './useAuth'
import { useTheme } from './useTheme'

// Which look this person chose. It is kept with their account, and also on the
// device so the page opens in the right colours. Nobody else's look changes.
const LookContext = createContext(null)
const KEY = 'lifeos-look'
const NONE = {}

function held(userId) {
  try {
    const v = JSON.parse(localStorage.getItem(KEY))
    return v?.user === userId ? v.look : NONE
  } catch { return NONE }
}
function hold(userId, look) {
  try { localStorage.setItem(KEY, JSON.stringify({ user: userId, look })) } catch { /* private window */ }
}

export function LookProvider({ children }) {
  const { user } = useAuth()
  const { isDark } = useTheme()
  const userId = user?.id
  const [mine, setMine] = useState({ user: null, look: NONE })
  const choice = !userId ? NONE : mine.user === userId ? mine.look : held(userId)
  const look = lookBy(choice.look)

  useEffect(() => {
    if (!userId) return
    let live = true
    supabase.from('dashboard_layout').select('card_order').eq('user_id', userId).eq('view', 'look').maybeSingle()
      .then(({ data, error }) => {
        if (!live || error) return
        const next = data?.card_order?.[0] || NONE
        hold(userId, next)
        setMine({ user: userId, look: next })
      })
    return () => { live = false }
  }, [userId])

  useLayoutEffect(() => {
    if (!look) return
    const root = document.documentElement
    const vars = lookVars(look, isDark)
    root.setAttribute('data-look', look.id)
    root.toggleAttribute('data-plain', !look.print)
    for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v)
    return () => {
      root.removeAttribute('data-look')
      root.removeAttribute('data-plain')
      for (const k of Object.keys(vars)) root.style.removeProperty(k)
    }
  }, [look, isDark])

  // Returns an error to show, or nothing.
  const save = useCallback(async change => {
    const before = choice
    const next = { id: 'look', ...choice, ...change }
    hold(userId, next)
    setMine({ user: userId, look: next })
    const { error } = await supabase.from('dashboard_layout')
      .upsert({ user_id: userId, view: 'look', card_order: [next] }, { onConflict: 'user_id,view' })
    if (error) {
      hold(userId, before)
      setMine({ user: userId, look: before })
    }
    return error
  }, [choice, userId])

  return <LookContext.Provider value={{ look, choice, save }}>{children}</LookContext.Provider>
}

export const useLook = () => useContext(LookContext)
