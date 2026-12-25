import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'

// Off until you switch it on, one partner at a time. They only see how many you did.
export default function SharedDay({ userId, sharing, onShare }) {
  const [partners, setPartners] = useState([])
  useEffect(() => {
    let here = true
    supabase.from('accountability_partners').select('partner_id').eq('user_id', userId).eq('status', 'accepted').then(async ({ data }) => {
      const ids = [...new Set((data || []).map(p => p.partner_id))]
      if (!ids.length) return
      const { data: people } = await supabase.from('profiles').select('id, display_name, email').in('id', ids)
      if (here) setPartners(ids.map(id => (people || []).find(p => p.id === id) || { id }))
    })
    return () => { here = false }
  }, [userId])
  if (!partners.length) return null
  return (
    <fieldset className="shared-day">
      <legend>Share how my day went</legend>
      <p>Around 10pm you each see how many to-dos and habits the other did, like "4 of 6". Never what they were, and nothing private counts. It starts once you've both ticked each other.</p>
      {partners.map(p => <label key={p.id}><input type="checkbox" checked={sharing.includes(p.id)} onChange={e => onShare(p.id, e.target.checked)} />Share with {p.display_name || p.email?.split('@')[0] || 'your partner'}</label>)}
    </fieldset>
  )
}
