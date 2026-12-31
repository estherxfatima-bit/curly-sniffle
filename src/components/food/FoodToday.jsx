import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { addDays, format, parseISO, startOfWeek } from 'date-fns'
import '../../energy.css'
import { supabase } from '../../lib/supabase'
import { bigCook, candidates, cookedOn, dishText, iso, swapDish, timeText } from '../../lib/food'
import { foodHome } from '../../lib/foodHome'
import { useEnergy } from '../../hooks/useEnergy'
import { useSave } from '../../hooks/useSave'
import { useStored } from '../../hooks/useStored'

const NOPE = 'That didn’t save. Check your connection and try again.'
const must = ({ data, error }) => { if (error) throw new Error(NOPE); return data }
const names = l => (l.length < 3 ? l.join(' and ') : `${l.slice(0, 2).join(', ')} and ${l.length - 2} more`)

// One line on Daily: what's for dinner. It only shows when something's planned.
export default function FoodToday({ userId, date }) {
  const { low } = useEnergy(), [row, setRow] = useState(null), today = iso(new Date())
  useEffect(() => {
    let live = true
    ;(async () => {
      const home = await foodHome(userId)
      const { data } = await supabase.from('food_plan').select('title, kind, extras').eq('user_id', home).eq('day', date).eq('slot', 'dinner').maybeSingle()
      if (live) setRow(data || null)
    })()
    return () => { live = false }
  }, [userId, date, low])
  if (low && date === today) return <LowDinner userId={userId} today={today} />
  return row ? <p className="fd-today">Dinner: <Link to="/wellness/food">{dishText(row)}</Link></p> : null
}

// On a low day: say when it's already made, offer something easier when it
// isn't, and let the big cook move. Nothing changes until it's tapped.
function LowDinner({ userId, today }) {
  const kept = useStored(userId, 'food'), habit = kept.value?.[0] || {}, [data, setData] = useState(null), [picking, setPicking] = useState(false), [at, setAt] = useState(0), [did, setDid] = useState(null), { busy, note, run } = useSave(), [mix] = useState(() => Math.random())
  const load = useCallback(async () => {
    const home = await foodHome(userId), from = iso(startOfWeek(parseISO(today), { weekStartsOn: 1 })), { data: team } = await supabase.from('food_members').select('user_id, joined')
    const others = home === userId && !(team || []).some(m => m.user_id !== userId && m.joined) ? [] : (team || []).filter(m => m.joined && m.user_id !== userId).map(m => m.user_id)
    const [rows, meals, tastes, people] = await Promise.all([
      supabase.from('food_plan').select('*').eq('user_id', home).gte('day', from).lte('day', iso(addDays(parseISO(from), 13))).order('day').then(must),
      supabase.from('saved_meals').select('*').in('user_id', [...new Set([home, userId, ...others])]).then(must), supabase.from('food_tastes').select('*').eq('user_id', userId).then(must),
      others.length ? supabase.from('profiles').select('id, display_name').in('id', others).then(r => r.data || []) : [],
    ])
    return { home, rows, meals, tastes: Object.fromEntries(tastes.map(t => [t.meal_id, t])), others: others.map(id => people.find(p => p.id === id)?.display_name || 'your partner') }
  }, [userId, today])
  useEffect(() => { let live = true; load().then(d => { if (live) setData(d) }).catch(() => {}); return () => { live = false } }, [load])
  if (!data || (kept.value === undefined && !kept.failed)) return null

  const { rows, meals, home, others } = data, row = rows.find(r => r.day === today && r.slot === 'dinner'), meal = row && meals.find(m => m.id === row.meal_id)
  const made = row && ['meal', 'leftovers'].includes(row.kind) ? cookedOn(row, rows, meals, habit) : null, cook = bigCook(rows, meals, habit, today), tomorrow = iso(addDays(parseISO(today), 1))
  const ready = !!made && made < today, inCook = cook.some(x => x.slot === 'dinner' && x.days.includes(today)), easy = meal?.effort === 1 && made === today
  const list = candidates({ slot: 'dinner', energy: 'low', meals: meals.filter(m => m.id !== row?.meal_id), tastes: data.tastes, day: today, mix: () => mix }).list.filter(m => m.effort === 1), three = list.length ? Array.from({ length: Math.min(3, list.length) }, (_, i) => list[(at + i) % list.length]) : []
  const theirs = others.length ? `This changes ${others.map(n => (n === 'your partner' ? 'your partner’s' : `${n}’s`)).join(' and ')} week too.` : ''

  // Put these places in the week as given, and remember how they were.
  const COLS = ['user_id', 'day', 'slot', 'kind', 'meal_id', 'title', 'extras', 'people', 'cooked', 'cook_on'], bare = r => Object.fromEntries(COLS.map(k => [k, r[k] ?? null]))
  const write = async list => { must(await supabase.from('food_plan').upsert(list.map(bare), { onConflict: 'user_id,day,slot' }).select()); setData(await load()) }
  const change = (list, says) => run(async () => {
    const was = list.map(r => rows.find(x => x.day === r.day && x.slot === r.slot)), empty = list.filter((_, i) => !was[i])
    await write(list); setPicking(false); setDid({ says, was: was.filter(Boolean), empty })
  })
  const undo = () => run(async () => {
    for (const r of did.empty) must(await supabase.from('food_plan').delete().eq('user_id', home).eq('day', r.day).eq('slot', r.slot).select())
    if (did.was.length) await write(did.was); else setData(await load())
    setDid(null)
  })
  const swap = m => change(swapDish({ row, rows, meal: m, day: today, userId: home }), `Tonight’s ${m.name} now.`)
  const later = () => change(cook.flatMap(x => x.cooks).map(r => ({ ...r, cook_on: tomorrow })), 'Your big cook is tomorrow now.')

  return (
    <div className="wk fd-low">
      {row && <p>Dinner: <Link to="/wellness/food">{dishText(row)}</Link>{ready ? '. Already made, just heat it up.' : easy ? '. An easy one.' : ''}
        {!ready && !easy && !inCook && row.kind !== 'out' && three.length > 0 && !picking && <button type="button" className="wk-link" onClick={() => setPicking(true)}>Swap for something easy</button>}</p>}
      {!row && three.length > 0 && !picking && <p>Nothing planned for dinner.<button type="button" className="wk-link" onClick={() => setPicking(true)}>Pick something easy</button></p>}
      {picking && <><div className="fd-easy">{three.map(m => <button type="button" key={m.id} disabled={busy} onClick={() => swap(m)}>{m.name}<small>{timeText(m.minutes) || 'Easy'}</small></button>)}</div><p>{list.length > 3 && <button type="button" className="wk-link" style={{ marginLeft: 0 }} onClick={() => setAt(n => n + 3)}>Show others</button>}<button type="button" className="wk-link" onClick={() => setPicking(false)}>Keep it as it is</button> {theirs}</p></>}
      {cook.length > 0 && <p>Today’s your big cook: {names(cook.map(x => x.name))}, to last until {format(parseISO(cook.flatMap(x => x.days).sort().at(-1)), 'EEEE')}.<button type="button" className="wk-link" disabled={busy} onClick={later}>Move it to tomorrow</button> {theirs}</p>}
      {did && <p role="status">{did.says}<button type="button" className="wk-link" disabled={busy} onClick={undo}>Undo</button></p>}
      {note}
    </div>
  )
}
