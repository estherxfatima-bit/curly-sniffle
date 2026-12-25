import { supabase } from './supabase'

// Copies a business task into the signed-in person's day or week, linked back
// so it ticks off in both places. Kept private: business tasks shouldn't show
// up for accountability partners who aren't in the business.
export function pullBusinessItem(item, { to, date, userId, spaceName }) {
  const linked = { user_id: userId, complete: false, is_private: true, business_item_id: item.id, priority_level: item.priority_level || null }
  return to === 'today'
    ? supabase.from('daily_todos').insert({ ...linked, text: item.title, date, category: spaceName }).select().single()
    : supabase.from('weekly_tasks').insert({
        ...linked, week_start: date, area: 'Business', action: spaceName,
        frequency: 'One-off', specific_task: item.title, carried_forward: false,
      }).select().single()
}

export async function loadPulledIds({ to, date, userId }) {
  const query = to === 'today'
    ? supabase.from('daily_todos').select('business_item_id').eq('user_id', userId).eq('date', date)
    : supabase.from('weekly_tasks').select('business_item_id').eq('user_id', userId).eq('week_start', date)
  const { data } = await query.eq('archived', false).not('business_item_id', 'is', null)
  return (data || []).map(r => r.business_item_id)
}

// The other way: a to-do or weekly task becomes a business task, and the
// original is linked to it. Marked private for the same reason as above.
export async function sendToBusiness({ from, source, values, space, userId, token }) {
  const { data: item, error } = await supabase.from('business_items')
    .insert({ ...values, kind: 'task', created_by: userId }).select().single()
  if (error) return { error }
  const { data, error: linkError } = await supabase.from(from === 'day' ? 'daily_todos' : 'weekly_tasks')
    .update({ business_item_id: item.id, is_private: true, [from === 'day' ? 'text' : 'specific_task']: item.title })
    .eq('id', source.id).select().single()
  if (linkError) {
    await supabase.from('business_items').delete().eq('id', item.id)
    return { error: linkError }
  }
  if (item.owner_id && item.owner_id !== userId) {
    const me = space.members.find(m => m.user_id === userId)?.display_name || 'Someone'
    fetch('/api/notify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token || ''}` },
      body: JSON.stringify({ to_user_id: item.owner_id, type: 'business_task', title: `${me} asked you to do a task`, body: item.title, link: '/', source_id: `business_task:${item.id}:${item.owner_id}`, space_id: space.id }),
    }).catch(() => {}) // it's saved either way
  }
  return { data, item }
}

// Once a day, put my due and late tasks into today, for spaces where I've
// switched that on. The dated update is the lock: only the first tab gets a row.
export async function autoPullToday({ userId, spaces, date }) {
  let added = 0
  for (const space of spaces) {
    const me = space.members.find(m => m.user_id === userId)
    if (!me?.auto_pull || me.auto_pulled_on >= date) continue
    const mine = supabase.from('business_members').update({ auto_pulled_on: date }).eq('space_id', space.id).eq('user_id', userId)
    const { data: claimed } = await mine.lt('auto_pulled_on', date).select('user_id')
    if (!claimed?.length) continue
    const [itemsRes, copiesRes] = await Promise.all([
      supabase.from('business_items').select('*').eq('space_id', space.id).eq('kind', 'task').eq('owner_id', userId).eq('done', false).lte('due_date', date),
      supabase.from('daily_todos').select('business_item_id').eq('user_id', userId).eq('complete', false).eq('archived', false).not('business_item_id', 'is', null),
    ])
    const have = new Set((copiesRes.data || []).map(r => r.business_item_id))
    const rows = (itemsRes.data || []).filter(i => i.stage !== 'waiting' && !i.asked_by && !i.is_milestone && !have.has(i.id))
      .map(i => ({ user_id: userId, complete: false, is_private: true, business_item_id: i.id, priority_level: i.priority_level || null, text: i.title, date, category: space.name }))
    const failed = itemsRes.error || copiesRes.error || (rows.length && (await supabase.from('daily_todos').insert(rows)).error)
    if (failed) { // let the next visit try again
      await supabase.from('business_members').update({ auto_pulled_on: me.auto_pulled_on }).eq('space_id', space.id).eq('user_id', userId)
      continue
    }
    added += rows.length
  }
  return added
}
