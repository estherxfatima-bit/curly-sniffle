import { supabase } from './supabase'

// Asks the server to re-read a linked Google Sheet.
export async function syncSource(id) {
  const { data: { session } } = await supabase.auth.getSession()
  try {
    const res = await fetch('/api/business-sync', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` }, body: JSON.stringify({ source_id: id }) })
    const out = await res.json()
    return res.ok ? { source: out.source } : { error: out.error || "That didn't work. Try again.", needsGoogle: out.needs_google }
  } catch { return { error: "Couldn't reach the server. Check your connection and try again." } }
}
