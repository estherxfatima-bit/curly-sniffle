import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'

// Your code, and adding someone with theirs.
export default function Invite({ user, onAdded }) {
  const [mine, setMine] = useState('')
  const [code, setCode] = useState('')
  const [says, setSays] = useState('')
  useEffect(() => {
    let here = true
    supabase.from('profiles').select('invite_code').eq('id', user.id).maybeSingle().then(async ({ data }) => {
      let found = data?.invite_code
      if (!found) {
        found = Math.random().toString(36).slice(2, 10).toUpperCase()
        await supabase.from('profiles').upsert({ id: user.id, invite_code: found, email: user.email })
      }
      if (here) setMine(found)
    })
    return () => { here = false }
  }, [user.id, user.email])
  async function add(e) {
    e.preventDefault()
    const { error } = await supabase.rpc('connect_accountability_partner', { p_code: code.trim().toUpperCase() })
    setSays(!error ? 'Added. You can see each other in Partners now.' : error.message.includes('own code') ? "That's your own code." : error.message.includes('No user found') ? 'Nobody has that code. Check it and try again.' : "That didn't work. Try again.")
    if (!error) { setCode(''); onAdded?.() }
  }
  return (
    <div className="pt-invite">
      <p>Your code is <b>{mine || '…'}</b> <button type="button" className="pt-link" onClick={() => navigator.clipboard.writeText(mine).then(() => setSays('Copied.'))}>Copy</button></p>
      <form onSubmit={add}><input aria-label="Their code" maxLength={8} value={code} onChange={e => setCode(e.target.value.toUpperCase())} placeholder="Their 8-letter code" /><button className="btn btn-career" disabled={code.trim().length < 8}>Add partner</button></form>
      {says && <p role="status" className="pt-quiet">{says}</p>}
    </div>
  )
}
