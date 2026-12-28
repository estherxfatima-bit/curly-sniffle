import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { addDays, format, parseISO, startOfWeek } from 'date-fns'
import { ChevronLeft, ChevronRight, Users } from 'lucide-react'
import '../weekly.css'
import '../finance.css'
import '../food.css'
import '../wellness.css'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { useFood } from '../hooks/useFood'
import { useSave } from '../hooks/useSave'
import { cookOf, fillWeek, iso, leftoversOf, repeatWeek, weekOf } from '../lib/food'
import Week from '../components/food/Week'
import Choose from '../components/food/Choose'
import Fill from '../components/food/Fill'
import Recipe from '../components/food/Recipe'
import EditRecipe from '../components/food/EditRecipe'
import AddPictures from '../components/food/AddPictures'
import Recipes from '../components/food/Recipes'
import Shop from '../components/food/Shop'
import Share from '../components/food/Share'

const TABS = [['week', 'This week'], ['recipes', 'Recipes'], ['shop', 'Shopping list']], CARD = ['name', 'image_url', 'ingredients', 'extras', 'steps', 'meals', 'effort', 'minutes', 'serves', 'keeps_days', 'source_url']

export default function FoodPage() {
  const { user } = useAuth(), [params, setParams] = useSearchParams(), tab = TABS.some(t => t[0] === params.get('tab')) ? params.get('tab') : 'week'
  const now = iso(new Date()), thisWeek = iso(startOfWeek(new Date(), { weekStartsOn: 1 })), [monday, setMonday] = useState(thisWeek), days = weekOf(monday), isNow = monday === thisWeek
  const food = useFood(user, monday), { data } = food, { busy, note, run } = useSave()
  const [side, setSide] = useState(null), [draft, setDraft] = useState(null), [energy, setEnergy] = useState('normal')
  const go = id => setParams(id === 'week' ? {} : { tab: id }, { replace: true }), move = n => { setDraft(null); setMonday(iso(addDays(parseISO(monday), n * 7))) }

  const counts = useMemo(() => (data?.plan || []).reduce((n, r) => { if (r.kind === 'meal' && r.meal_id) n[r.meal_id] = (n[r.meal_id] || 0) + 1; return n }, {}), [data])
  if (!data) return <div className="wk fd"><p className="wk-empty">{food.failed ? <>Your food didn’t load. <button className="wk-link" onClick={food.refresh}>Try again</button></> : 'Loading…'}</p></div>

  const saved = data.plan.filter(r => r.user_id === data.home), week = saved.filter(r => days.includes(r.day)), rows = draft ? [...week, ...draft.rows] : week
  const shopRows = data.group && !data.group.together ? data.plan.filter(r => days.includes(r.day)) : week, people = data.group?.together ? Math.max(1, data.joined.length) : 1
  const meals = data.meals, before = saved.filter(r => weekOf(iso(addDays(parseISO(monday), -7))).includes(r.day)), again = repeatWeek(before.filter(r => r.meal_id || r.kind !== 'meal'), week, days, data.home)

  // A place in the week is either saved or still a suggestion, and each changes where it lives.
  const withRest = row => [row, ...leftoversOf(row, rows)]
  const drop = async list => { const inDraft = list.filter(r => !r.id); if (inDraft.length) setDraft(d => ({ ...d, rows: d.rows.filter(r => !inDraft.includes(r)) })); if (list.some(r => r.id)) await food.change({ drop: list.filter(r => r.id) }) }
  const put = spot => async add => {
    const old = spot.row ? withRest(spot.row) : [], free = add.filter((r, i) => !i || !rows.some(x => !old.includes(x) && x.day === r.day && x.slot === r.slot))
    if (draft && !spot.row?.id) { setDraft(d => ({ ...d, rows: [...d.rows.filter(r => !old.includes(r)), ...free] })); return }
    await food.change({ drop: old.filter(r => r.id), add: free })
  }
  const editRow = async (row, patch) => {
    if (row.id) await food.edit(row, patch)
    else { const next = { ...row, ...patch }; setDraft(d => ({ ...d, rows: d.rows.map(r => (r === row ? next : r)) })); setSide(s => ({ ...s, row: next })) }
  }
  const suggest = choice => { const got = fillWeek({ ...choice, days, rows: week, meals, tastes: data.tastes, counts, people, userId: data.home, from: now }); setEnergy(choice.energy); setDraft({ rows: got.rows, short: got.short, none: got.none, choice }); setSide(null); go('week') }
  const tell = async (to, make) => { const { data: { session } } = await supabase.auth.getSession(), mine = user.user_metadata?.full_name?.split(' ')[0] || user.email?.split('@')[0] || 'Your partner'; fetch('/api/notify', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token || ''}` }, body: JSON.stringify({ to_user_id: to, ...make(mine) }) }).catch(() => {}) } // the invite's on their Food page either way

  const tonight = isNow && rows.find(r => r.day === now && r.slot === 'dinner'), cooks = rows.filter(r => r.kind === 'meal').length, rest = rows.filter(r => r.kind === 'leftovers').length, first = parseISO(monday), last = parseISO(days[6])
  const range = `${format(first, first.getMonth() === last.getMonth() ? 'd' : 'd MMM')} to ${format(last, first.getMonth() === last.getMonth() ? 'd MMMM' : 'd MMM')}`
  const live = side?.row?.id ? rows.find(r => r.id === side.row.id) : side?.row, openMeal = side && meals.find(m => m.id === (side.meal || live?.meal_id)), inTeam = data.team.filter(m => m.user_id !== user.id && m.joined).map(m => data.names[m.user_id] || 'your partner')

  return (
    <div className="wk mo fd">
      <Link className="fd-home" to="/wellness"><ChevronLeft size={17} />Wellness</Link>
      <header className="wk-head fd-head">
        <div>
          <nav aria-label="Weeks"><button aria-label="The week before" onClick={() => move(-1)}><ChevronLeft size={20} /></button><span>{range}</span><button aria-label="The week after" onClick={() => move(1)}><ChevronRight size={20} /></button>{!isNow && <button className="wk-today" onClick={() => { setDraft(null); setMonday(thisWeek) }}>This week</button>}</nav>
          <div><h1>{tonight ? <><small>Tonight</small>{tonight.kind === 'leftovers' ? 'Leftover ' : ''}{tonight.title}</> : isNow ? 'What’s for dinner?' : 'Food'}</h1></div>
        </div>
        <div className="fd-side"><p>{cooks ? <>{cooks} to make{rest ? `, ${rest} from leftovers` : ''}</> : 'Nothing planned yet'}</p><button type="button" onClick={() => setSide({ kind: 'share' })}><Users size={17} />{inTeam.length ? `With ${inTeam.join(' and ')}` : 'Plan with a partner'}</button></div>
      </header>

      {data.invites.map(i => { const g = data.groups.find(x => x.id === i.group_id); return g && <div className="wk-ask" key={i.group_id}><span><b>{data.names[g.created_by] || 'Your partner'}</b> wants to plan food with you. {g.together ? 'You’d share one week and one shopping list.' : 'You’d keep your own weeks and share a shopping list.'} They’d see your recipes too.</span><span className="fd-answer"><button className="btn btn-career" disabled={busy} onClick={() => run(() => food.call('food_answer', { p_group: i.group_id, p_yes: true }))}>Accept</button><button className="wk-link" disabled={busy} onClick={() => run(() => food.call('food_answer', { p_group: i.group_id, p_yes: false }))}>No thanks</button></span></div> })}
      {note}

      <div className="wk-bar-top">
        <div role="tablist" aria-label="Food">{TABS.map(([id, name]) => <button key={id} role="tab" aria-selected={tab === id} aria-pressed={tab === id} onClick={() => go(id)}>{id === 'week' && !isNow ? 'The week' : name}</button>)}</div>
        {tab === 'week' && !draft && meals.length > 0 && <div className="fd-acts">{again.length > 0 && <button type="button" className="btn fd-more" onClick={() => setDraft({ rows: again, short: [], none: [] })}>Repeat last week</button>}{days[6] >= now && <button type="button" className="btn btn-career" onClick={() => setSide({ kind: 'fill' })}>Fill my week</button>}</div>}
        {tab === 'recipes' && meals.length > 0 && <button type="button" className="btn btn-career" onClick={() => setSide({ kind: 'edit' })}>Add a recipe</button>}
      </div>

      {tab === 'week' && draft && (
        <div className="fd-draft" role="status">
          <p><b>{draft.rows.length ? 'Here’s an idea. Nothing’s saved yet.' : 'There wasn’t anything to fill in.'}</b> {draft.rows.length > 0 && 'Tap any meal to swap it.'}{draft.short.length > 0 && ` You don’t have many ${draft.choice?.energy === 'up' ? 'bigger' : 'easy'} ${draft.short.join(' or ')} recipes, so I’ve mixed in others.`}{draft.none.length > 0 && ` There aren’t enough ${draft.none.join(' or ')} recipes to fill every day.`}</p>
          <span>{draft.rows.length > 0 && <button type="button" className="btn btn-career" disabled={busy} onClick={() => run(async () => { await food.change({ add: draft.rows }); setDraft(null) })}>Keep it all</button>}{draft.choice && <button type="button" className="btn fd-more" disabled={busy} onClick={() => suggest(draft.choice)}>Show me another</button>}<button type="button" className="wk-link" onClick={() => setDraft(null)}>Cancel</button></span>
        </div>
      )}
      {tab === 'week' && !meals.length && <div className="fd-none"><h2>Add a few meals you like first</h2><p>Paste a TikTok link, or type three things you already cook. Then your week can fill itself.</p><button type="button" className="btn btn-career" onClick={() => setSide({ kind: 'edit' })}>Add a recipe</button></div>}
      {tab === 'week' && <Week days={days} today={now} rows={rows} meals={meals} onOpen={spot => setSide(spot.row?.meal_id && meals.some(m => m.id === spot.row.meal_id) ? { kind: 'recipe', row: spot.row, spot } : { kind: 'choose', spot })} />}
      {tab === 'recipes' && <Recipes data={data} me={user.id} onPictures={list => setSide({ kind: 'pictures', list })} onOpen={m => setSide({ kind: 'recipe', meal: m.id })} onAdd={() => setSide({ kind: 'edit' })} />}
      {tab === 'shop' && <Shop rows={shopRows} data={data} food={food} />}

      {side?.kind === 'fill' && <Fill days={days} today={now} onGo={suggest} onClose={() => setSide(null)} />}
      {side?.kind === 'choose' && <Choose key={cookOf(side.spot)} spot={side.spot} rows={rows} days={days} data={data} counts={counts} people={people} energy={draft?.choice?.lowDays?.includes(side.spot.day) ? 'low' : energy} nextMonday={iso(addDays(first, 7))} taste={food.taste} onPick={put(side.spot)} onRemove={row => drop(withRest(row))} onClose={() => setSide(null)} />}
      {side?.kind === 'recipe' && openMeal && <Recipe meal={openMeal} row={live} rows={rows} data={data} me={user.id} food={food} onRow={editRow} onEdit={() => setSide({ kind: 'edit', meal: openMeal })} onSwap={() => setSide({ kind: 'choose', spot: { ...side.spot, row: live } })} onRemove={row => drop(withRest(row))} onCopy={async () => { const x = await food.saveMeal(Object.fromEntries(CARD.map(k => [k, openMeal[k]]))); setSide({ kind: 'recipe', meal: x.id }) }} onClose={() => setSide(null)} />}
      {side?.kind === 'edit' && <EditRecipe meal={side.meal} userId={user.id} saveMeal={food.saveMeal} onSaved={m => { setSide({ kind: 'recipe', meal: m.id }) }} onClose={() => setSide(null)} />}
      {side?.kind === 'pictures' && <AddPictures list={side.list} me={user.id} saveMeal={food.saveMeal} onClose={() => setSide(null)} />}
      {side?.kind === 'share' && <Share data={data} me={user.id} call={food.call} tell={tell} onClose={() => setSide(null)} />}
    </div>
  )
}
