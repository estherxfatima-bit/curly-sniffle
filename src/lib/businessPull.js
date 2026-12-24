import { supabase } from './supabase'
import { AREA_BY_ID } from './business'

// Copies a business task into the signed-in person's day or week, linked back
// so it ticks off in both places. Kept private: business tasks shouldn't show
// up for accountability partners who aren't in the business.
export function pullBusinessItem(item, { to, date, userId }) {
  const linked = { user_id: userId, complete: false, is_private: true, business_item_id: item.id }
  return to === 'today'
    ? supabase.from('daily_todos').insert({ ...linked, text: item.title, date, category: 'Sanctum' }).select().single()
    : supabase.from('weekly_tasks').insert({
        ...linked, week_start: date, area: 'Business', action: AREA_BY_ID[item.area].label,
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
