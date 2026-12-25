// Nudges nobody has answered get one more phone alert the next morning.
import { supabaseAdmin } from './db.js'
import { sendPushToSubscriptions } from './webpush.js'

const HOUR = 36e5
const isWaiting = n => !n.metadata?.reply && !n.metadata?.plain && !n.metadata?.chased

export async function runNudgeReminder(now = Date.now()) {
  const { data, error } = await supabaseAdmin.from('notifications').select('id, user_id, title, body, link, metadata')
    .eq('type', 'nudge').eq('read', false)
    .gte('created_at', new Date(now - 96 * HOUR).toISOString()).lte('created_at', new Date(now - 6 * HOUR).toISOString())
  if (error) return { sent: 0, error: error.message }
  const people = {}
  for (const n of (data || []).filter(isWaiting)) (people[n.user_id] ||= []).push(n)
  let sent = 0
  for (const [userId, list] of Object.entries(people)) {
    // Marked first, so running the job twice can't send the same alert twice.
    for (const n of list) await supabaseAdmin.from('notifications').update({ metadata: { ...n.metadata, chased: true } }).eq('id', n.id)
    const one = list.length === 1
    await sendPushToSubscriptions(supabaseAdmin, userId, {
      title: one ? `Still waiting: ${list[0].title}` : `${list.length} nudges are waiting for you`,
      body: one ? list[0].body || '' : list.map(n => n.body).filter(Boolean).slice(0, 3).join('\n'),
      url: (one && list[0].link) || '/', tag: 'nudges',
    })
    sent++
  }
  return { sent }
}
