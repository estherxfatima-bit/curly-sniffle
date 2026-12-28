import { supabase } from './supabase'

// Whose week it is: yours, or the one you share.
export async function foodHome(userId) {
  const { data: mine } = await supabase.from('food_members').select('group_id').eq('user_id', userId).eq('joined', true).maybeSingle()
  const { data: group } = mine ? await supabase.from('food_groups').select('created_by, together').eq('id', mine.group_id).maybeSingle() : {}
  return group?.together ? group.created_by : userId
}
