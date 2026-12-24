import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from './useAuth'

let cache = { userId: null, promise: null }

function fetchMembers(userId) {
  if (cache.userId !== userId) {
    cache = {
      userId,
      promise: supabase.from('business_members').select('user_id, display_name').order('display_name')
        .then(({ data, error }) => {
          if (error) { cache = { userId: null, promise: null }; return [] }
          return data || []
        }),
    }
  }
  return cache.promise
}

// The business hub is only for its members. Everyone else gets an empty list
// back from the database, so the nav link, page and card stay hidden.
export function useBusinessMembers() {
  const { user } = useAuth()
  const userId = user?.id
  const [state, setState] = useState({ userId: null, members: [] })

  useEffect(() => {
    if (!userId) return
    let live = true
    fetchMembers(userId).then(members => { if (live) setState({ userId, members }) })
    return () => { live = false }
  }, [userId])

  const ready = !!userId && state.userId === userId
  const members = ready ? state.members : []
  return { members, isMember: members.some(m => m.user_id === userId), loading: !ready }
}
