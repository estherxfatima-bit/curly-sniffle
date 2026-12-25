import { addDays, format, parseISO } from 'date-fns'
import { supabase } from './supabase'
import { byUrgency, dueState } from './business'
import { pullBusinessItem } from './businessPull'
import { acceptGiven, iso } from './partners'
import { PRIORITY_LABELS, parseTimeAllocationToMinutes } from './constants'
import { addTodos, fromArea, remove as dropTodo } from './todos'
import { addTasks, areaOfGoal, bringForward, loadWeek, stateOf, takeBack, target, whenText } from './weekly'

const must = ({ data, error }) => { if (error) throw error; return data || [] }
const drop = id => supabase.from('weekly_tasks').delete().eq('id', id).then(must)
const AREAS = { Health: 'Health/Wellness', Work: 'Career', Errands: 'Personal' }
const areaFrom = c => (['Career', 'Creative', 'Personal', 'Financial', 'Business', 'Other'].includes(c) ? c : AREAS[c] || 'Personal')
const SAID = { partly: 'Partly. ', not_done: 'Not done. ' }

// Everything that could go into a week, or into a day when day is given, by where it comes from. Each thing knows
// how to add itself and, where that makes sense, how to take itself back out.
export async function loadSources({ userId, week, day, tasks, goals, milestones, steps, spaces }) {
  const name = t => t.specific_task ?? t.text
  const have = new Set(tasks.map(t => name(t).trim().toLowerCase())), known = text => have.has((text || '').trim().toLowerCase())
  const put = async ({ category, ...row }) => {
    if (!day) return (await addTasks(userId, week, [row]))[0]
    const { area, specific_task: text, ...rest } = row
    return (await addTodos(userId, day, [{ text, category: category || fromArea(area), ...rest }]))[0]
  }
  const out = id => (day ? dropTodo(id) : drop(id))
  const simple = (id, title, sub, row, after, before) => ({
    id, title, sub, row: tasks.find(t => name(t) === title) || null,
    add: async () => { const made = await put({ specific_task: title, ...row }); if (after) await after(); return made },
    undo: async made => { await out(made.id); if (before) await before() },
  })

  const last = async () => (await loadWeek(userId, iso(addDays(parseISO(week), -7)))).filter(t => !t.complete && !t.dismissed && !t.recurring).map(t => {
    const row = tasks.find(x => x.carried_from === t.id)
    if (!row && known(t.specific_task)) return null
    return { id: t.id, title: t.specific_task, sub: stateOf(t) ? SAID[stateOf(t)] + (t.notes || '') : 'You haven’t said what happened yet', from: t, ask: !stateOf(t), row: row || null, add: from => bringForward(from || t, week), undo: made => takeBack(made, t) }
  }).filter(Boolean)

  // The week's own list, what's planned for this day first. A subtask can come on its own.
  const thisWeek = async () => {
    const at = (parseISO(day).getDay() + 6) % 7, on = t => (t.plan_days || []).includes(at) || t.day_of_week === at
    const open = (await loadWeek(userId, week)).filter(t => !t.complete && !t.dismissed && !(t.done_days || []).includes(at)).sort((a, b) => on(b) - on(a))
    return open.flatMap(t => [{
      ...simple(t.id, t.specific_task, [whenText(t, at), t.goal_id && goals.find(g => g.id === t.goal_id)?.primary_goal].filter(Boolean).join(', ') || 'On this week’s list', {
        area: t.area, weekly_task_ref_id: t.id, goal_id: t.goal_id, milestone_id: t.milestone_id, priority_level: t.priority_level, is_private: t.is_private ?? false,
        business_item_id: t.business_item_id, duration_minutes: parseTimeAllocationToMinutes(t.time_allocation) || null,
      }), row: tasks.find(x => x.weekly_task_ref_id === t.id) || null,
    }, ...(target(t) > 1 ? [] : (t.subtasks || []).filter(s => !s.complete && !known(s.text)).map(s => simple(`${t.id}:${s.id}`, s.text, `Part of ${t.specific_task}`, { area: t.area, goal_id: t.goal_id })))])
  }

  const goal = async () => goals.flatMap(g => {
    const list = milestones.filter(m => m.goal_id === g.id), area = areaOfGoal(g)
    return list.flatMap((m, i) => {
      if (m.complete) return []
      const sub = `${g.primary_goal}, milestone ${i + 1} of ${list.length}`, link = { area, goal_id: g.id, milestone_id: m.id }
      const all = steps.filter(s => s.milestone_id === m.id), open = all.filter(s => !s.complete)
      return all.length ? open.map(s => simple(s.id, s.text, `${sub}, ${m.title}`, link)) : [simple(m.id, m.title, sub, link)]
    })
  })

  const business = async () => {
    if (!spaces.length) return []
    const [items, areas] = await Promise.all([
      supabase.from('business_items').select('*').eq('kind', 'task').eq('done', false).then(must),
      supabase.from('business_areas').select('id, name').then(must),
    ])
    return items.filter(i => !i.asked_by && (!i.owner_id || i.owner_id === userId || (i.collaborator_ids || []).includes(userId))).sort((a, b) => !a.owner_id - !b.owner_id || byUrgency(a, b)).map(i => ({
      id: i.id, title: i.title, row: tasks.find(t => t.business_item_id === i.id) || null,
      sub: [areas.find(a => a.id === i.area_id)?.name, i.due_date ? `${dueState(i) === 'overdue' ? 'was due' : 'due'} ${format(parseISO(i.due_date), 'EEE d MMM')}` : 'no date', i.owner_id ? null : 'nobody has it'].filter(Boolean).join(', '),
      add: () => pullBusinessItem(i, { to: day ? 'today' : 'week', date: day || week, userId, spaceName: spaces.find(s => s.id === i.space_id)?.name || 'Business' }).then(r => { if (r.error) throw r.error; return r.data }),
      undo: made => out(made.id),
    }))
  }

  const partner = async () => {
    const given = must(await supabase.from('partner_assignments').select('*').eq('to_user_id', userId).eq('status', 'pending').order('created_at'))
    if (!given.length) return []
    const people = must(await supabase.from('profiles').select('id, display_name, email').in('id', [...new Set(given.map(a => a.from_user_id))]))
    return given.map(a => {
      const p = people.find(x => x.id === a.from_user_id), name = p?.display_name || p?.email?.split('@')[0] || 'your partner'
      return {
        id: a.id, title: a.text, who: name, ask_id: a.from_user_id, row: null,
        sub: [`From ${name}`, a.priority_level && `${PRIORITY_LABELS[a.priority_level].toLowerCase()} priority`, a.due_date && `by ${format(parseISO(a.due_date), 'EEE d MMM')}`].filter(Boolean).join(', '),
        add: async () => {
          const error = await acceptGiven(a, userId, { to: 'week', date: week })
          if (error) throw error
          return must(await supabase.from('weekly_tasks').select('*').eq('user_id', userId).eq('partner_assignment_id', a.id).eq('week_start', week))[0]
        },
      }
    })
  }

  const later = async () => must(await supabase.from('task_backlog').select('*').eq('user_id', userId).order('created_at', { ascending: false })).map(b => ({ ...simple(
    b.id, b.text, b.source_date ? `Saved from ${format(parseISO(b.source_date), 'EEE d MMM')}` : 'Saved for later', { area: areaFrom(b.category), category: b.category, goal_id: b.goal_id },
    () => supabase.from('task_backlog').delete().eq('id', b.id).then(must), () => supabase.from('task_backlog').insert(b).then(must)), remove: () => supabase.from('task_backlog').delete().eq('id', b.id).then(must) }))

  const dump = async () => must(await supabase.from('idea_parking_lot').select('*').eq('user_id', userId).eq('acted_on', false).order('created_at', { ascending: false })).map(i => simple(
    i.id, i.text, `Written down on ${format(parseISO(i.created_at), 'd MMMM')}`, { area: areaFrom(i.category) },
    () => supabase.from('idea_parking_lot').update({ acted_on: true }).eq('id', i.id).then(must), () => supabase.from('idea_parking_lot').update({ acted_on: false }).eq('id', i.id).then(must)))

  const content = async () => must(await supabase.from('content_ideas').select('id, title, status, created_at').eq('user_id', userId).order('created_at', { ascending: false }))
    .filter(c => c.status !== 'Posted' && c.title).sort((a, b) => (a.status === 'Idea') - (b.status === 'Idea')).map(c => simple(c.id, c.title, c.status || 'Idea', { area: 'Creative' }))

  // The next step of everything being learnt now.
  const learning = async () => {
    const tracks = must(await supabase.from('learning_tracks').select('*').eq('user_id', userId)).filter(t => ['In progress', 'Not started'].includes(t.status))
    if (!tracks.length) return []
    const list = must(await supabase.from('learning_steps').select('id, track_id, title, status, sort_order').in('track_id', tracks.map(t => t.id)).order('sort_order'))
    return tracks.flatMap(t => {
      const own = list.filter(s => s.track_id === t.id), next = own.findIndex(s => s.status !== 'Done')
      return next < 0 || (t.status === 'Not started' && next === 0 && own[0].status === 'Not started') ? [] : [simple(own[next].id, own[next].title, `${t.name}, step ${next + 1} of ${own.length}`, { area: 'Personal', goal_id: t.goal_id })]
    })
  }

  const all = day ? [['week', 'This week', 'This week’s list', thisWeek], ['goals', 'Goals', 'Quarterly goals', goal], ['business', 'Business', 'Business', business], ['later', 'Saved for later', 'Saved for later', later], ['dump', 'Brain dump', 'Brain dump', dump]] : [['last', 'Last week', 'Left from last week', last], ['goals', 'Goals', 'Quarterly goals', goal], ['business', 'Business', 'Business', business], ['partner', 'Partner', 'From your partner', partner],
    ['later', 'Saved for later', 'Saved for later', later], ['dump', 'Brain dump', 'Brain dump', dump], ['content', 'Content', 'Content', content], ['learning', 'Learning', 'Learning', learning]]
  return Promise.all(all.map(async ([id, short, title, load]) => {
    try {
      const items = await load(), who = id === 'partner' && new Set(items.map(i => i.who)).size === 1 ? items[0].who : null
      return { id, items, short: who || short, title: who ? `From ${who}` : title }
    } catch (e) { console.error('[weekly]', id, e.message); return { id, items: [], short, title, failed: true } }
  }))
}
