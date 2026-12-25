// /api/notify — insert an in-app notification + optional push notification for a user.
// Called by the frontend after partner task assignment (or any future server-originated event).
// POST { to_user_id, type, title, body, link, source_id, space_id?, about?, reply? }
// Header: Authorization: Bearer <supabase access token>
import { createClient } from '@supabase/supabase-js'
import { sendPushToSubscriptions } from './_lib/webpush.js'

const supabase = createClient(
  process.env.VITE_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
)

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })

  const authHeader = req.headers.authorization || ''
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null
  if (!token) return res.status(401).json({ error: 'Missing Authorization header' })

  const { data: userData, error: userErr } = await supabase.auth.getUser(token)
  if (userErr || !userData?.user) return res.status(401).json({ error: 'Invalid token' })

  const { to_user_id, type, title, body, link, source_id, space_id, about, reply, plain, reply_to } = req.body || {}
  if (!to_user_id || !type || !title) {
    return res.status(400).json({ error: 'to_user_id, type, and title are required' })
  }

  const me = userData.user.id
  // Links only ever point inside the app.
  const inside = typeof link === 'string' && /^\/(?![/\\])/.test(link) ? link : null

  // Everything else only goes between partners, or people who share a business.
  if (!type.startsWith('business_') && to_user_id !== me) {
    const [{ data: partners }, { data: shared }] = await Promise.all([
      supabase.from('accountability_partners').select('user_id, partner_id').eq('status', 'accepted').in('user_id', [me, to_user_id]).in('partner_id', [me, to_user_id]),
      supabase.from('business_members').select('space_id, user_id').in('user_id', [me, to_user_id]),
    ])
    const mine = (shared || []).filter(m => m.user_id === me).map(m => m.space_id)
    const linked = (partners || []).some(p => p.user_id !== p.partner_id) || (shared || []).some(m => m.user_id === to_user_id && mine.includes(m.space_id))
    if (!linked) return res.status(403).json({ error: 'Not connected to this person' })
  }

  // Business alerts only go between people in the same space, and only if the
  // person getting them has that kind switched on.
  if (type.startsWith('business_')) {
    const { data: people } = await supabase.from('business_members')
      .select('user_id, notify_assigned, notify_comments').eq('space_id', String(space_id || '')).in('user_id', [to_user_id, userData.user.id])
    const to = people?.find(p => p.user_id === to_user_id)
    if (!to || !people.some(p => p.user_id === userData.user.id)) return res.status(403).json({ error: 'Not in the same space' })
    if (type === 'business_comment' ? !to.notify_comments : !to.notify_assigned) return res.status(200).json({ ok: true, muted: true })
  }

  // Insert in-app notification (upsert so duplicate source_ids are silently ignored)
  const row = {
    user_id: to_user_id,
    type,
    title,
    body: body || null,
    link: inside,
    source_id: source_id || `${type}:${Date.now()}`,
  }
  // Who sent a nudge comes from their sign-in, never from what the browser says.
  if (type === 'nudge') {
    const { data: sender } = await supabase.from('profiles').select('display_name, email').eq('id', me).maybeSingle()
    const name = sender?.display_name || userData.user.user_metadata?.full_name?.trim().split(' ')[0] || sender?.email?.split('@')[0] || 'Your partner'
    row.title = plain ? `${name} sent you a message${about ? ` about ${String(about).slice(0, 120)}` : ''}` : reply ? `${name} replied${about ? ` about ${String(about).slice(0, 120)}` : ''}` : about ? `${name} nudged you about ${String(about).slice(0, 120)}` : `${name} nudged you`
    // What it answers is looked up, and only if they really sent it to this person.
    const { data: asked } = reply && typeof reply_to === 'string' && /^[0-9a-f-]{36}$/i.test(reply_to)
      ? await supabase.from('comments').select('content').eq('id', reply_to).eq('user_id', to_user_id).eq('partner_id', me).maybeSingle() : {}
    row.metadata = { sender_id: me, sender_name: name, about: about ? String(about).slice(0, 200) : null, reply: !!reply, plain: !!plain, quote: asked?.content?.slice(0, 300) || null }
  }
  // A test is only ever sent to yourself, and isn't kept in the list.
  if (type === 'test' && to_user_id !== me) return res.status(403).json({ error: 'Tests only go to yourself' })
  const { error: insertErr } = type === 'test' ? {} : await supabase
    .from('notifications')
    .upsert([row], { onConflict: 'user_id,type,source_id', ignoreDuplicates: type !== 'nudge' })

  if (insertErr) console.error('[api/notify] insert error', insertErr)

  // Best-effort push notification
  const pushResult = await sendPushToSubscriptions(supabase, to_user_id, {
    title: row.title,
    body: [row.metadata?.quote && `You said: ${row.metadata.quote.slice(0, 80)}`, body].filter(Boolean).join('\n'),
    url: inside || '/',
    tag: row.source_id,
  })

  return res.status(200).json({ ok: true, pushSent: pushResult.sent })
}
