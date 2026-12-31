import { useCallback, useEffect, useMemo, useState } from 'react'
import { addDays, parseISO } from 'date-fns'
import { supabase } from '../lib/supabase'
import { iso } from '../lib/food'

const NOPE = "That didn't save. Check your connection and try again."
const must = ({ data, error }) => { if (error) throw new Error(/^(You|That)/.test(error.message) ? error.message : NOPE); return data }

// Everything on the Food page. home is whose week it is: yours, or the shared one.
export function useFood(user, monday) {
  const me = user.id, [data, setData] = useState(null), [failed, setFailed] = useState(false)
  const load = useCallback(async () => {
    try {
      const [members, shares, links] = await Promise.all([supabase.from('food_members').select('*').then(must), supabase.from('recipe_shares').select('owner_id, viewer_id').then(r => r.data || []), supabase.from('accountability_partners').select('partner_id').eq('user_id', me).eq('status', 'accepted').then(must)])
      const mine = members.find(m => m.user_id === me && m.joined), invites = members.filter(m => m.user_id === me && !m.joined)
      const groups = members.length ? await supabase.from('food_groups').select('*').then(must) : [], group = mine ? groups.find(g => g.id === mine.group_id) : null
      const team = group ? members.filter(m => m.group_id === group.id) : [], joined = team.filter(m => m.joined).map(m => m.user_id)
      const home = group?.together ? group.created_by : me, shopHome = group?.created_by || me, eaters = group?.together ? [home] : joined.length ? joined : [me]
      const from = shares.filter(s => s.viewer_id === me && !joined.includes(s.owner_id)).map(s => s.owner_id)
      const people = [...new Set([...from, ...links.map(l => l.partner_id), ...members.map(m => m.user_id), ...groups.map(g => g.created_by)])].filter(id => id !== me)
      const [own, given, tastes, plan, marks, fridge, names, known] = await Promise.all([
        supabase.from('saved_meals').select('*').in('user_id', joined.length ? joined : [me]).order('created_at').then(must), from.length ? supabase.from('saved_meals').select('*').in('user_id', from).order('created_at').then(must) : [], supabase.from('food_tastes').select('*').eq('user_id', me).then(must),
        supabase.from('food_plan').select('*').in('user_id', eaters).gte('day', iso(addDays(parseISO(monday), -56))).lte('day', iso(addDays(parseISO(monday), 6))).order('day').then(must),
        supabase.from('food_shop').select('*').eq('user_id', shopHome).gte('week_start', iso(addDays(parseISO(monday), -84))).lte('week_start', monday).then(must), supabase.from('food_fridge').select('item').eq('user_id', shopHome).order('created_at').then(must), people.length ? supabase.from('profiles').select('id, display_name, email').in('id', people).then(must) : [],
        people.length ? supabase.from('business_members').select('user_id, display_name').in('user_id', people).then(r => r.data || []) : [], // the name they use in a shared business
      ])
      // Recipes someone shared can go in your week, unless the week is joint: the other person couldn't open them.
      const meals = group ? own : [...own, ...given]
      return { given, viewers: shares.filter(s => s.owner_id === me).map(s => s.viewer_id), monday, fridge: fridge.map(f => f.item), meals, plan, marks: marks.filter(m => m.week_start === monday), earlier: marks.filter(m => m.week_start < monday && !m.label), group, team, invites, groups, home, shopHome, joined, partners: links.map(l => l.partner_id), tastes: Object.fromEntries(tastes.map(t => [t.meal_id, t])), names: Object.fromEntries(names.map(p => [p.id, p.display_name || known.find(k => k.user_id === p.id && k.display_name)?.display_name || p.email?.split('@')[0]])) }
    } catch (e) { console.error('[food]', e.message); return null }
  }, [me, monday])
  const refresh = useCallback(async () => { const got = await load(); if (got) setData(got); setFailed(!got) }, [load])
  useEffect(() => {
    let live = true
    const go = () => load().then(got => { if (live) { if (got) setData(got); setFailed(!got) } }), back = () => { if (!document.hidden) go() }
    go(); document.addEventListener('visibilitychange', back) // your partner may have changed it since
    return () => { live = false; document.removeEventListener('visibilitychange', back) }
  }, [load])

  const actions = useMemo(() => {
    const plan = f => setData(d => ({ ...d, plan: f(d.plan) }))
    return {
      // Swap some places in the week for others.
      async change({ drop = [], add = [] }) {
        if (drop.length) { must(await supabase.from('food_plan').delete().in('id', drop.map(r => r.id)).select()); plan(l => l.filter(r => !drop.some(x => x.id === r.id))) }
        if (add.length) { const rows = must(await supabase.from('food_plan').upsert(add.map(({ user_id, day, slot, kind, meal_id = null, title, extras = [], people, cooked = null }) => ({ user_id, day, slot, kind, meal_id, title: title.slice(0, 160), extras, people, cooked })), { onConflict: 'user_id,day,slot' }).select()); plan(l => [...l.filter(r => !rows.some(x => x.user_id === r.user_id && x.day === r.day && x.slot === r.slot)), ...rows]) }
      },
      async edit(row, patch) { const [x] = must(await supabase.from('food_plan').update(patch).eq('id', row.id).select()); if (!x) throw new Error(NOPE); plan(l => l.map(r => (r.id === x.id ? x : r))) },
      async mark(user_id, item_key, patch, label) {
        const [x] = must(await supabase.from('food_shop').upsert({ user_id, week_start: monday, item_key, ...(label && { label }), ...patch }, { onConflict: 'user_id,week_start,item_key' }).select())
        setData(d => ({ ...d, marks: [...d.marks.filter(m => m.item_key !== item_key), x] }))
      },
      async unmark(id) { must(await supabase.from('food_shop').delete().eq('id', id).select()); setData(d => ({ ...d, marks: d.marks.filter(m => m.id !== id) })) },
      // What's in the kitchen, kept in the same place as the shopping list.
      async fridge(user_id, { in: got = [], out = [] }) {
        if (got.length) must(await supabase.from('food_fridge').upsert(got.map(item => ({ user_id, item })), { onConflict: 'user_id,item', ignoreDuplicates: true }))
        if (out.length) must(await supabase.from('food_fridge').delete().eq('user_id', user_id).in('item', out))
        setData(d => ({ ...d, fridge: [...new Set([...d.fridge, ...got])].filter(x => !out.includes(x)) }))
      },
      async saveMeal(meal, id) {
        const [x] = must(id ? await supabase.from('saved_meals').update(meal).eq('id', id).select() : await supabase.from('saved_meals').insert({ ...meal, user_id: me }).select())
        if (!x) throw new Error(NOPE)
        setData(d => ({ ...d, meals: [...d.meals.filter(m => m.id !== x.id), x] })); return x
      },
      async removeMeal(id) { must(await supabase.from('saved_meals').delete().eq('id', id).select()); setData(d => ({ ...d, meals: d.meals.filter(m => m.id !== id), plan: d.plan.map(r => (r.meal_id === id ? { ...r, meal_id: null } : r)) })) },
      async taste(meal_id, patch) { const [x] = must(await supabase.from('food_tastes').upsert({ user_id: me, meal_id, ...patch }, { onConflict: 'user_id,meal_id' }).select()); setData(d => ({ ...d, tastes: { ...d.tastes, [meal_id]: x } })) },
      async shareRecipes(viewer_id, on) {
        must(on ? await supabase.from('recipe_shares').insert({ owner_id: me, viewer_id }).select() : await supabase.from('recipe_shares').delete().eq('owner_id', me).eq('viewer_id', viewer_id).select())
        setData(d => ({ ...d, viewers: on ? [...d.viewers, viewer_id] : d.viewers.filter(v => v !== viewer_id) }))
      },
      async call(name, args) { must(await supabase.rpc(name, args)); await refresh() },
    }
  }, [me, monday, refresh])
  return { data: data?.monday === monday ? data : null, failed, refresh, ...actions }
}
