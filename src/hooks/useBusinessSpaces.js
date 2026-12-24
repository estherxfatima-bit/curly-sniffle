import { useEffect, useSyncExternalStore } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './useAuth'

// One shared copy of "which business spaces am I in, and who else is there",
// used by the page, the dashboard card and the pull-task menus.
let state = { userId: null, spaces: [], loading: true, error: null }
const listeners = new Set()
const set = next => { state = next; listeners.forEach(l => l()) }
const subscribe = l => { listeners.add(l); return () => listeners.delete(l) }

export async function reloadSpaces(userId) {
  const [s, m] = await Promise.all([
    supabase.from('business_spaces').select('*').order('created_at'),
    supabase.from('business_members').select('*').order('created_at'),
  ])
  if (state.userId !== userId) return
  const error = s.error || m.error
  if (error) { set({ userId, spaces: [], loading: false, error }); return }
  const spaces = s.data.map(space => ({ ...space, members: m.data.filter(x => x.space_id === space.id) }))
  set({ userId, spaces, loading: false, error: null })
}

const EMPTY = { userId: null, spaces: [], loading: true, error: null }

export function useBusinessSpaces() {
  const { user } = useAuth()
  const userId = user?.id
  const snap = useSyncExternalStore(subscribe, () => state)

  useEffect(() => {
    if (!userId || state.userId === userId) return
    set({ ...EMPTY, userId })
    reloadSpaces(userId)
  }, [userId])

  return snap.userId === userId ? snap : EMPTY
}
