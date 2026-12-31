import { createContext, useContext, useMemo } from 'react'
import { useStored } from './useStored'

// The pages this person has taken out of their own menu. Kept on the device
// too, so the menu doesn't flash the hidden ones while it loads.
const Hidden = createContext({ hidden: [] })
const KEY = 'lifeos-hidden-pages'
const held = id => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v?.user === id && Array.isArray(v.pages) ? v.pages : [] } catch { return [] } }
const hold = (id, pages) => { try { localStorage.setItem(KEY, JSON.stringify({ user: id, pages })) } catch { /* private window */ } }

export function HiddenPagesProvider({ userId, children }) {
  const { value, save } = useStored(userId, 'hidden-pages')
  const state = useMemo(() => {
    const hidden = value ?? held(userId)
    if (value) hold(userId, value)
    return { hidden, ready: value !== undefined, setHidden: async (page, on) => { const next = on ? [...new Set([...hidden, page])] : hidden.filter(p => p !== page); await save(next); hold(userId, next) } }
  }, [value, save, userId])
  return <Hidden.Provider value={state}>{children}</Hidden.Provider>
}
// eslint-disable-next-line react-refresh/only-export-components
export const useHiddenPages = () => useContext(Hidden)
