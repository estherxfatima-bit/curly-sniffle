import { useCallback, useEffect, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { X } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { iso } from '../../lib/wellness'
import { useSave } from '../../hooks/useSave'

const nice = d => format(parseISO(d), 'd MMM yyyy')
const number = v => v.replace(/[^\d.]/g, '').slice(0, 7)

// Measurements, for anyone who wants them. Out of the way for everyone else.
export function Body({ userId }) {
  const [list, setList] = useState(null), [unit, setUnit] = useState('kg'), [day, setDay] = useState(iso(new Date())), [weight, setWeight] = useState(''), [name, setName] = useState(''), [value, setValue] = useState(''), { busy, note, run } = useSave()
  const load = useCallback(() => Promise.all([supabase.from('body_measurements').select('*').eq('user_id', userId).order('date'), supabase.from('user_preferences').select('weight_unit').eq('user_id', userId).maybeSingle()]), [userId])
  useEffect(() => { let live = true; load().then(([m, p]) => { if (live) { setList(m.data || []); setUnit(p.data?.weight_unit || 'kg') } }); return () => { live = false } }, [load])
  const save = e => { e.preventDefault(); run(async () => {
    const { data, error } = await supabase.from('body_measurements').insert({ user_id: userId, date: day, weight: weight ? Number(weight) : null, custom_measurements: name.trim() && value ? { [name.trim()]: Number(value) } : {} }).select().single()
    if (error) throw new Error("That didn't save. Check your connection and try again.")
    setList(l => [...l, data].sort((a, b) => a.date.localeCompare(b.date))); setWeight(''); setValue('')
  }) }
  const remove = id => run(async () => { const { error } = await supabase.from('body_measurements').delete().eq('id', id); if (error) throw new Error("That didn't delete. Try again."); setList(l => l.filter(m => m.id !== id)) })
  if (!list) return <p className="wk-empty">Loading…</p>
  const lines = [['Weight', m => m.weight, unit], ...[...new Set(list.flatMap(m => Object.keys(m.custom_measurements || {})))].map(k => [k, m => m.custom_measurements?.[k], ''])].map(([title, get, u]) => ({ title, u, points: list.filter(m => get(m) != null).map(m => ({ date: format(parseISO(m.date), 'd MMM'), value: Number(get(m)) })) })).filter(l => l.points.length > 1)
  return (
    <div className="mo-split">
      <form className="fd-form" onSubmit={save}><h2>Body measurements</h2>
        <div className="fd-nums"><label>Date<input type="date" value={day} onChange={e => e.target.value && setDay(e.target.value)} /></label><label>Weight, {unit}<input inputMode="decimal" value={weight} onChange={e => setWeight(number(e.target.value))} /></label></div>
        <div className="fd-nums"><label>Something else<input placeholder="Waist" maxLength={40} value={name} onChange={e => setName(e.target.value)} /></label><label>Amount<input inputMode="decimal" value={value} onChange={e => setValue(number(e.target.value))} /></label></div>
        {note}<footer><button className="btn btn-career" disabled={busy || !(weight || (name.trim() && value))}>Save</button></footer>
      </form>
      <div>{lines.map(l => <section key={l.title}><h2>{l.title}</h2><ResponsiveContainer width="100%" height={170}><LineChart data={l.points}><CartesianGrid vertical={false} stroke="var(--border)" /><XAxis dataKey="date" tick={{ fontSize: 13, fill: 'var(--text-2)' }} /><YAxis width={38} domain={['auto', 'auto']} tick={{ fontSize: 13, fill: 'var(--text-2)' }} /><Tooltip formatter={v => [`${v}${l.u}`, l.title]} /><Line dataKey="value" stroke="var(--wellness)" strokeWidth={2.5} /></LineChart></ResponsiveContainer></section>)}
        {[...list].reverse().map(m => <div className="we-move" key={m.id}><p><b>{nice(m.date)}</b><small>{[m.weight != null && `${m.weight}${unit}`, ...Object.entries(m.custom_measurements || {}).map(([k, v]) => `${k} ${v}`)].filter(Boolean).join(', ')}</small></p><button type="button" className="fd-x" aria-label={`Remove ${nice(m.date)}`} disabled={busy} onClick={() => remove(m.id)}><X size={16} /></button></div>)}
        {!list.length && <p className="wk-quiet">Nothing here yet.</p>}</div>
    </div>
  )
}

// What was written before Food existed. Kept to read.
export function OldMeals({ userId }) {
  const [weeks, setWeeks] = useState(null)
  useEffect(() => {
    let live = true
    Promise.all(['meal_plans', 'grocery_lists', 'meal_plan_archive', 'grocery_list_archive'].map(t => supabase.from(t).select('*').eq('user_id', userId))).then(([p, g, pa, ga]) => {
      if (!live) return
      const by = {}, put = (list, get) => (list.data || []).forEach(x => { const w = (by[x.week_start] ||= { week: x.week_start, plans: new Set(), items: new Set() }); get(x, w) })
      const plan = (x, w) => [x.plan_text, x.prep_notes].forEach(t => t?.trim() && w.plans.add(t.trim())), list = (x, w) => (x.items || []).forEach(i => i.text && w.items.add(i.text))
      put(p, plan); put(pa, plan); put(g, list); put(ga, list)
      setWeeks(Object.values(by).filter(w => w.plans.size || w.items.size).sort((a, b) => b.week.localeCompare(a.week)))
    })
    return () => { live = false }
  }, [userId])
  if (!weeks) return <p className="wk-empty">Loading…</p>
  return <div className="we-old"><h2>Old meal notes</h2><p className="wk-quiet">What you wrote before Food. It’s all still here to read.</p>{weeks.map(w => <section key={w.week}><h3>Week of {nice(w.week)}</h3>{[...w.plans].map((t, i) => <p key={i} className="we-text">{t}</p>)}{w.items.size > 0 && <p className="wk-quiet">Shopping: {[...w.items].join(', ')}</p>}</section>)}{!weeks.length && <p className="wk-quiet">Nothing was written down.</p>}</div>
}
