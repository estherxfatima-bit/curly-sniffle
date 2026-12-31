import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { addDays, format, parseISO, startOfWeek } from 'date-fns'
import { ChevronLeft, ChevronRight, Users } from 'lucide-react'
import '../weekly.css'
import '../finance.css'
import '../food.css'
import '../wellness.css'
import { useAuth } from '../hooks/useAuth'
import { useFood } from '../hooks/useFood'
import { useSave } from '../hooks/useSave'
import { useStored } from '../hooks/useStored'
import { cookOf, iso, leftoversOf, repeatWeek, weekOf } from '../lib/food'
import Week, { Prep } from '../components/food/Week'
import Choose from '../components/food/Choose'
import Build from '../components/food/Build'
import Recipe from '../components/food/Recipe'
import EditRecipe from '../components/food/EditRecipe'
import AddPictures from '../components/food/AddPictures'
import Recipes from '../components/food/Recipes'
import Shop from '../components/food/Shop'
import Share from '../components/food/Share'
import SharePanel from '../components/partners/SharePanel'
import { tellPartner, useShares } from '../hooks/useShares'

const TABS = [['week', 'This week'], ['recipes', 'Recipes'], ['shop', 'Shopping list']], CARD = ['name', 'image_url', 'ingredients', 'extras', 'steps', 'meals', 'effort', 'minutes', 'serves', 'keeps_days', 'source_url', 'cost', 'nutrition']

export default function FoodPage() {
  const { user } = useAuth(), [params, setParams] = useSearchParams(), tab = TABS.some(t => t[0] === params.get('tab')) ? params.get('tab') : 'week'
  const now = iso(new Date()), thisWeek = iso(startOfWeek(new Date(), { weekStartsOn: 1 })), [monday, setMonday] = useState(() => { const w = params.get('week'); return /^\d{4}-\d\d-\d\d$/.test(w) && !isNaN(parseISO(w)) ? iso(startOfWeek(parseISO(w), { weekStartsOn: 1 })) : thisWeek }), days = weekOf(monday), isNow = monday === thisWeek
  const shares = useShares(user.id, 'recipes'), food = useFood(user, monday), { data } = food, kept = useStored(user.id, 'food'), habit = kept.value?.[0] || {}, { busy, note, run } = useSave()
  const [side, setSide] = useState(null), [draft, setDraft] = useState(null), [cleared, setCleared] = useState(null)
  const go = id => setParams(id === 'week' ? {} : { tab: id }, { replace: true }), move = n => { setDraft(null); setCleared(null); setMonday(iso(addDays(parseISO(monday), n * 7))) }

  const setHabit = async patch => { if (kept.failed || kept.value === undefined) throw new Error('That didn’t save. Refresh the page and try again.'); await kept.save([{ ...habit, ...patch }]) }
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
  // Start the week over. Days that have gone stay as they were, and it can all be put back.
  const ahead = week.filter(r => r.day >= now)
  const clear = () => run(async () => { await food.change({ drop: ahead }); setCleared(ahead) })
  const unclear = () => run(async () => { await food.change({ add: cleared.filter(r => !week.some(x => x.day === r.day && x.slot === r.slot)) }); setCleared(null) })
  const tell = (to, make) => tellPartner(user, to, make) // the invite's on their Food page either way

  const tonight = isNow && rows.find(r => r.day === now && r.slot === 'dinner'), cooks = rows.filter(r => r.kind === 'meal').length, rest = rows.filter(r => r.kind === 'leftovers').length, first = parseISO(monday), last = parseISO(days[6])
  const range = `${format(first, first.getMonth() === last.getMonth() ? 'd' : 'd MMM')} to ${format(last, first.getMonth() === last.getMonth() ? 'd MMMM' : 'd MMM')}`
  const live = side?.row?.id ? rows.find(r => r.id === side.row.id) : side?.row, openMeal = side && [...meals, ...data.given].find(m => m.id === (side.meal || live?.meal_id)), inTeam = data.team.filter(m => m.user_id !== user.id && m.joined).map(m => data.names[m.user_id] || 'your partner')

  return (
    <div className="wk mo fd">
      <Link className="fd-home" to="/wellness"><ChevronLeft size={17} />Wellness</Link>
      <header className="wk-head fd-head">
        <div>
          <nav aria-label="Weeks"><button aria-label="The week before" onClick={() => move(-1)}><ChevronLeft size={20} /></button><span>{range}</span><button aria-label="The week after" onClick={() => move(1)}><ChevronRight size={20} /></button>{!isNow && <button className="wk-today" onClick={() => { setDraft(null); setCleared(null); setMonday(thisWeek) }}>This week</button>}</nav>
          <div><h1>{tonight ? <><small>Tonight</small>{tonight.kind === 'leftovers' && habit.cooks !== 'bulk' ? 'Leftover ' : ''}{tonight.title}</> : isNow ? 'What’s for dinner?' : 'Food'}</h1></div>
        </div>
        <div className="fd-side"><p>{cooks ? <>{cooks} to cook{rest ? habit.cooks === 'bulk' ? `, ${rest} already made` : `, ${rest} from leftovers` : ''}</> : 'Nothing planned yet'}</p><button type="button" onClick={() => setSide({ kind: 'share' })}><Users size={17} />{inTeam.length ? `With ${inTeam.join(' and ')}` : 'Plan with a partner'}</button></div>
      </header>

      {data.invites.map(i => { const g = data.groups.find(x => x.id === i.group_id); return g && <div className="wk-ask" key={i.group_id}><span><b>{data.names[g.created_by] || 'Your partner'}</b> wants to plan food with you. {g.together ? 'You’d share one week and one shopping list.' : 'You’d keep your own weeks and share a shopping list.'} They’d see your recipes too.</span><span className="fd-answer"><button className="btn btn-career" disabled={busy} onClick={() => run(() => food.call('food_answer', { p_group: i.group_id, p_yes: true }))}>Accept</button><button className="wk-link" disabled={busy} onClick={() => run(() => food.call('food_answer', { p_group: i.group_id, p_yes: false }))}>No thanks</button></span></div> })}
      {note}

      <div className="wk-bar-top">
        <div role="tablist" aria-label="Food">{TABS.map(([id, name]) => <button key={id} role="tab" aria-selected={tab === id} aria-pressed={tab === id} onClick={() => go(id)}>{id === 'week' && !isNow ? 'The week' : name}</button>)}</div>
        {tab === 'week' && !draft && meals.length > 0 && <div className="fd-acts">{ahead.length > 0 && <button type="button" className="wk-link" disabled={busy} onClick={clear}>{ahead.length < week.length ? 'Clear from today' : 'Clear the week'}</button>}{again.length > 0 && <button type="button" className="btn fd-more" onClick={() => setDraft({ rows: again })}>Repeat last week</button>}{days[6] >= now && <button type="button" className="btn btn-career" onClick={() => setSide({ kind: 'build' })}>Build my week</button>}</div>}
        {tab === 'recipes' && (meals.length > 0 || data.given.length > 0) && <div className="fd-acts">{meals.some(m => m.user_id === user.id) && <button type="button" className="btn fd-more" onClick={() => setSide({ kind: 'sharing' })}>Share my recipes</button>}<button type="button" className="btn btn-career" onClick={() => setSide({ kind: 'edit' })}>Add a recipe</button></div>}
      </div>

      {tab === 'week' && cleared && !draft && <div className="fd-draft" role="status"><p><b>Cleared {cleared.length} {cleared.length === 1 ? 'meal' : 'meals'}.</b> Your recipes are all still there.</p><span><button type="button" className="btn fd-more" disabled={busy} onClick={unclear}>Undo</button></span></div>}
      {tab === 'week' && draft && (
        <div className="fd-draft" role="status">
          <p><b>{draft.rows.length ? 'Last week again. Nothing’s saved yet.' : 'There’s nothing left here.'}</b> {draft.rows.length > 0 && 'Tap any meal to swap it.'}</p>
          <span>{draft.rows.length > 0 && <button type="button" className="btn btn-career" disabled={busy} onClick={() => run(async () => { await food.change({ add: draft.rows }); setDraft(null) })}>Keep it all</button>}<button type="button" className="wk-link" onClick={() => setDraft(null)}>Cancel</button></span>
        </div>
      )}
      {tab === 'week' && !meals.length && <div className="fd-none"><h2>Add a few meals you like first</h2><p>Paste a TikTok link, or type three things you already cook. Then you can build a week from them.</p><button type="button" className="btn btn-career" onClick={() => setSide({ kind: 'edit' })}>Add a recipe</button></div>}
      {tab === 'week' && habit.cooks === 'bulk' && <Prep rows={rows} meals={meals} monday={monday} on={habit.on} today={now} />}
      {tab === 'week' && <Week bulk={habit.cooks === 'bulk'} on={habit.on} monday={monday} days={days} today={now} rows={rows} meals={meals} onOpen={spot => setSide(spot.row?.meal_id && meals.some(m => m.id === spot.row.meal_id) ? { kind: 'recipe', row: spot.row, spot } : { kind: 'choose', spot })} />}
      {tab === 'recipes' && <Recipes data={data} me={user.id} onPictures={list => setSide({ kind: 'pictures', list })} onOpen={m => setSide({ kind: 'recipe', meal: m.id })} onAdd={() => setSide({ kind: 'edit' })} />}
      {tab === 'shop' && <Shop rows={shopRows} data={data} food={food} budget={habit.budget} setBudget={budget => setHabit({ budget })} />}

      {side?.kind === 'build' && <Build days={days} today={now} rows={week} data={data} counts={counts} people={people} habit={habit} setHabit={setHabit} saved={ahead.length} cleared={cleared} setFridge={x => food.fridge(data.shopHome, x)} shared={inTeam.join(' and ')} onClear={clear} onUnclear={unclear} note={note} onSave={async add => { await food.change({ add }); setCleared(null) }} onClose={() => setSide(null)} />}
      {side?.kind === 'choose' && <Choose key={cookOf(side.spot)} spot={side.spot} rows={rows} days={days} data={data} counts={counts} people={people} today={now} cooks={habit.cooks} onRow={editRow} nextMonday={iso(addDays(first, 7))} taste={food.taste} onPick={put(side.spot)} onRemove={row => drop(withRest(row))} onClose={() => setSide(null)} />}
      {side?.kind === 'recipe' && openMeal && <Recipe meal={openMeal} row={live} rows={rows} data={data} me={user.id} food={food} days={days} today={now} cooks={habit.cooks} onMore={add => put({})(add)} onRow={editRow} onEdit={() => setSide({ kind: 'edit', meal: openMeal })} onSwap={() => setSide({ kind: 'choose', spot: { ...side.spot, row: live } })} onRemove={row => drop(withRest(row))} onCopy={async () => { const x = await food.saveMeal(Object.fromEntries(CARD.map(k => [k, openMeal[k]]))); setSide({ kind: 'recipe', meal: x.id }) }} onClose={() => setSide(null)} />}
      {side?.kind === 'edit' && <EditRecipe meal={side.meal} userId={user.id} saveMeal={food.saveMeal} onSaved={m => { setSide({ kind: 'recipe', meal: m.id }) }} onClose={() => setSide(null)} />}
      {side?.kind === 'pictures' && <AddPictures list={side.list} me={user.id} saveMeal={food.saveMeal} onClose={() => setSide(null)} />}
      {side?.kind === 'sharing' && <SharePanel title="Share my recipes" shares={shares} seeing="Can see your recipes" already={Object.fromEntries(data.joined.map(id => [id, 'Sees them already, as you plan food together']))}
        says="They can look at your recipes and save their own copies. They can’t change yours, and they won’t see your week, your shopping list or your favourites."
        onShared={id => { const n = data.meals.filter(m => m.user_id === user.id).length; tell(id, mine => ({ type: 'food_share', title: `${mine} shared ${n} recipe${n === 1 ? '' : 's'} with you`, body: 'Have a look, and save your own copy of any you like', link: '/wellness/food?tab=recipes', source_id: `recipes:${id}:${Date.now()}` })) }} onClose={() => setSide(null)} />}
      {side?.kind === 'share' && <Share data={data} me={user.id} call={food.call} tell={tell} onClose={() => setSide(null)} />}
    </div>
  )
}
