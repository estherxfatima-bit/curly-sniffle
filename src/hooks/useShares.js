import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const NOPE = 'That didn’t save. Check your connection and try again.'

// Who can see your recipes or your books, and whose you can see.
export function useShares(me, kind) {
  const [got, setGot] = useState({ partners: [], viewers: [], names: {}, owners: [] })
  const load = useCallback(async () => {
    const [shares, links] = await Promise.all([supabase.from('partner_shares').select('owner_id, viewer_id').eq('kind', kind), supabase.from('accountability_partners').select('partner_id').eq('user_id', me).eq('status', 'accepted')])
    const partners = [...new Set((links.data || []).map(l => l.partner_id))], rows = shares.data || []
    const { data: people } = partners.length ? await supabase.from('profiles').select('id, display_name, email').in('id', partners) : { data: [] }
    return { partners, viewers: rows.filter(s => s.owner_id === me).map(s => s.viewer_id), owners: rows.filter(s => s.viewer_id === me).map(s => s.owner_id), names: Object.fromEntries(partners.map(id => { const p = people?.find(x => x.id === id); return [id, p?.display_name || p?.email?.split('@')[0] || 'Your partner'] })) }
  }, [me, kind])
  useEffect(() => { let live = true; load().then(x => { if (live) setGot(x) }); return () => { live = false } }, [load])
  const share = useCallback(async (viewer_id, on) => {
    const row = { owner_id: me, viewer_id, kind }
    const { error } = on ? await supabase.from('partner_shares').insert(row) : await supabase.from('partner_shares').delete().match(row)
    if (error) throw new Error(NOPE)
    setGot(g => ({ ...g, viewers: on ? [...g.viewers, viewer_id] : g.viewers.filter(v => v !== viewer_id) }))
  }, [me, kind])
  return { ...got, share }
}

// Lets them know. They'll see it on the page either way.
export async function tellPartner(user, to, make) {
  const { data: { session } } = await supabase.auth.getSession(), mine = user.user_metadata?.full_name?.split(' ')[0] || user.email?.split('@')[0] || 'Your partner'
  fetch('/api/notify', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` }, body: JSON.stringify({ to_user_id: to, ...make(mine) }) }).catch(() => {})
}
