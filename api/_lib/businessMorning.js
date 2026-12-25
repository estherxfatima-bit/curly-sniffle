// The optional morning alert: what's late or due today in each business you're
// in, plus a short look back on Mondays. Sent as an in-app and phone alert.
import { supabaseAdmin } from './db.js'
import { sendPushToSubscriptions } from './webpush.js'
import { switchedOff } from './dayAlerts.js'

const londonDay = (d = new Date()) => d.toLocaleDateString('en-CA', { timeZone: 'Europe/London' })
const plus = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10)
const isMonday = day => new Date(`${day}T12:00:00Z`).getUTCDay() === 1

export function morningText(items, userId, today) {
  const open = items.filter(i => !i.done)
  const mine = open.filter(i => i.owner_id === userId || (i.collaborator_ids || []).includes(userId))
  const now = mine.filter(i => i.due_date && i.due_date <= today).sort((a, b) => (a.due_date < b.due_date ? -1 : 1))
  const lines = []
  if (now.length) {
    const late = now.filter(i => i.due_date < today).length
    lines.push(`${now.length} due${late ? ` (${late} late)` : ' today'}: ${now.slice(0, 3).map(i => i.title).join('; ')}${now.length > 3 ? `; and ${now.length - 3} more` : ''}`)
  }
  if (isMonday(today)) {
    const finished = items.filter(i => i.done && i.done_at && londonDay(new Date(i.done_at)) >= plus(today, -7)).length
    const ahead = open.filter(i => i.due_date && i.due_date >= today && i.due_date <= plus(today, 6)).length
    if (finished || ahead) lines.push(`Last week: ${finished} finished. This week: ${ahead} due across the team.`)
  }
  return lines.join('\n')
}

export async function runBusinessMorning(today = londonDay()) {
  const { data: members, error } = await supabaseAdmin.from('business_members').select('space_id, user_id, business_spaces(name)').eq('morning_alert', true)
  if (error) return { sent: 0, error: error.message }
  let sent = 0
  for (const m of members) {
    const { data: items, error: itemsError } = await supabaseAdmin.from('business_items').select('title, owner_id, collaborator_ids, due_date, done, done_at')
      .eq('space_id', m.space_id).eq('kind', 'task').or(`done.eq.false,done_at.gte.${plus(today, -8)}`)
    if (itemsError) { console.error('[business-morning]', itemsError.message); continue }
    const body = morningText(items, m.user_id, today)
    if (!body) continue
    // One a day even if the job runs twice: the second insert is ignored and returns nothing.
    const { data: made, error: insertError } = await supabaseAdmin.from('notifications')
      .upsert([{ user_id: m.user_id, type: 'business_morning', title: `${m.business_spaces?.name || 'Business'} today`, body, link: '/business/today', source_id: `business_morning:${m.space_id}:${today}` }], { onConflict: 'user_id,type,source_id', ignoreDuplicates: true }).select('id')
    if (insertError) { console.error('[business-morning]', insertError.message); continue }
    if (!made?.length) continue
    sent++
    if ((await switchedOff(m.user_id)).includes('business_morning')) continue
    await sendPushToSubscriptions(supabaseAdmin, m.user_id, { title: `${m.business_spaces?.name || 'Business'} today`, body, url: '/business/today' })
  }
  return { sent }
}
