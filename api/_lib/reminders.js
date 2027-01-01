// Timed reminders on to-dos. A timer in the database calls this when one is due.
import { supabaseAdmin } from './db.js'
import { sendPushToSubscriptions } from './webpush.js'
import { sayTime } from '../../src/lib/when.js'

export async function isTimer(given) {
  if (typeof given !== 'string' || given.length < 32) return false
  const { data } = await supabaseAdmin.from('app_timer').select('secret').eq('id', 1).maybeSingle()
  return !!data && data.secret === given
}

export const words = t => (t.remind_before >= 1440 ? `Tomorrow at ${sayTime(t.scheduled_time)}` : t.remind_before > 0 ? `At ${sayTime(t.scheduled_time)}` : `It’s ${sayTime(t.scheduled_time)}`)

export async function runReminders(now = new Date()) {
  // Marked as sent first, so two calls at once can't send the same one twice.
  const { data, error } = await supabaseAdmin.from('daily_todos').update({ reminded_at: now.toISOString() })
    .lte('remind_at', now.toISOString()).gt('remind_at', new Date(now - 72e5).toISOString()).is('reminded_at', null).eq('complete', false).eq('archived', false)
    .select('id, user_id, text, scheduled_time, remind_before, remind_at')
  if (error) return { status: 500, body: { error: error.message } }
  let sent = 0
  for (const t of data || []) {
    const title = t.text.slice(0, 120), body = words(t), link = `/?find=${t.id}`
    await supabaseAdmin.from('notifications').upsert([{ user_id: t.user_id, type: 'todo_reminder', title, body, link, source_id: `${t.id}:${t.remind_at}` }], { onConflict: 'user_id,type,source_id', ignoreDuplicates: true })
    try { sent += (await sendPushToSubscriptions(supabaseAdmin, t.user_id, { title, body, url: link, tag: `todo:${t.id}` })).sent } catch (e) { console.error('[reminders]', e.message) }
  }
  return { status: 200, body: { due: data?.length || 0, sent } }
}
