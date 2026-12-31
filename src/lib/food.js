// The thinking behind Food. Nothing here talks to the database, so every
// suggestion and amount can be checked on its own.
import { alwaysIn, stapleOf } from './foodMatch.js'
import { addDays, differenceInCalendarDays, format, parseISO, startOfWeek } from 'date-fns'

export const SLOTS = ['breakfast', 'lunch', 'dinner', 'snack']
export const EFFORT = { 1: 'Easy', 2: 'Medium', 3: 'Big cook' }
export const ENERGY = [
  { id: 'low', name: 'Low', says: 'Easy meals, and repeats are fine', effort: [1] },
  { id: 'normal', name: 'Normal', says: 'Mostly easy and medium, with one big cook', effort: [1, 2] },
  { id: 'up', name: 'Up for cooking', says: 'New recipes and bigger cooks', effort: [2, 3] },
]
export const cap = s => s[0].toUpperCase() + s.slice(1)
export const iso = d => format(d, 'yyyy-MM-dd')
export const weekOf = monday => Array.from({ length: 7 }, (_, i) => iso(addDays(parseISO(monday), i)))

// ── Reading an ingredient ──
const PARTS = { '½': .5, '¼': .25, '¾': .75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': .125 }
const UNITS = { g: 'g', gram: 'g', grams: 'g', kg: 'kg', ml: 'ml', l: 'l', litre: 'l', litres: 'l', tsp: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp', tbsp: 'tbsp', tbsps: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp', cup: 'cup', cups: 'cup', handful: 'handful', handfuls: 'handful', tin: 'tin', tins: 'tin', can: 'tin', cans: 'tin', clove: 'clove', cloves: 'clove', slice: 'slice', slices: 'slice', pack: 'pack', packs: 'pack', bunch: 'bunch', bunches: 'bunch', block: 'block', blocks: 'block', pinch: 'pinch', pinches: 'pinch' }
const NUM = '(?:\\d+\\s*[½¼¾⅓⅔⅛]|[½¼¾⅓⅔⅛]|\\d+\\s+\\d+/\\d+|\\d+/\\d+|\\d+(?:\\.\\d+)?)'
function number(s) {
  const t = s.trim(), part = t.match(/[½¼¾⅓⅔⅛]/)?.[0]
  if (part) return (parseFloat(t) || 0) + PARTS[part]
  if (t.includes('/')) return t.split(/\s+/).reduce((n, x) => { const [a, b] = x.split('/').map(Number); return n + (b ? a / b : a) }, 0)
  return Number(t)
}
// "400g chicken mince", "1½ tbsp soy sauce", "2-3 eggs", "about 3 handfuls of spinach, chopped"
export function readLine(line) {
  const text = String(line).trim().replace(/^[-•*]\s*/, ''), about = /^(about|around|roughly|~)\s*/i, s = text.replace(about, '')
  const m = s.match(new RegExp(`^(${NUM})(?:\\s*(?:-|–|to)\\s*(${NUM}))?\\s*(.*)$`, 'i'))
  if (!m || !m[3]) return { text, amount: null, unit: '', name: s.split(',')[0].trim(), about: about.test(text) }
  const amount = number(m[2] || m[1]), word = m[3].match(/^([a-z]+)\b\.?\s*(?:of\s+)?(.*)$/i), unit = word && UNITS[word[1].toLowerCase()]
  const name = (unit && word[2] ? word[2] : m[3]).split(',')[0].replace(/\s*\(.*?\)\s*/g, ' ').trim()
  return { text, amount: unit === 'kg' || unit === 'l' ? amount * 1000 : amount, unit: unit && word[2] ? ({ kg: 'g', l: 'ml' }[unit] || unit) : '', name, about: about.test(text) }
}
const DROP = /\b(fresh|freshly|large|small|medium|ripe|chopped|diced|sliced|minced|grated|crushed|ground|dried|low[- ]fat|full[- ]fat|light|cooked|raw|skinless|boneless|runny|plain|of|a|the|some)\b/g
const KEEP = /\b(ground (beef|turkey|pork|cumin|coriander)|dried (mint|parsley|herbs))\b/
const bare = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim() // purée is puree
// "Large eggs" and "egg" are the same thing on a shopping list.
export function keyOf(name) {
  const low = bare(name), t = (KEEP.test(low) ? low : low.replace(DROP, ' ')).replace(/[^a-z& ]/g, ' ').replace(/\s+/g, ' ').trim() || low
  return t.replace(/\b([a-z]{2,}?)(oes|ies|s)\b$/, (w, stem, end) => (/(ss|us|is)$/.test(w) || ['hummus', 'couscous', 'chips', 'oats', 'noodles', 'flakes', 'greens', 'lentils', 'beans', 'chickpeas', 'peas', 'seeds'].includes(w) ? w : end === 'ies' ? `${stem}y` : end === 'oes' ? `${stem}o` : stem))
}
const AISLES = [
  ['Tins and cupboard', /\b(tins?|tinned|stock|broth|sauce|paste|puree|oil|vinegar|honey|sugar|flour|rice|pasta|orzo|noodles?|couscous|quinoa|lentils?|chickpeas?|beans?|oats?|seeds?|nuts?|chocolate|coconut|mustard|mayo\w*|ketchup|sriracha|mirin|capers|olives|syrup|breadcrumbs|panko|cornstarch|cornflour|tahini|salsa|tortilla chips|rice paper|stevia|harissa|jam|peanut butter)\b/],
  ['Herbs and spices', /\b(salt|pepper(?!s)|paprika|cumin|turmeric|cinnamon|oregano|chilli (flakes|powder)|chili (flakes|powder)|garlic (powder|granules)|onion (powder|granules)|seasoning|mixed herbs|dried \w+|cayenne|gochugaru|sumac|spice|biryani)\b/],
  ['Meat and fish', /\b(chicken|beef|turkey|pork|lamb|mince|sausages?|chipolatas?|bacon|ham|salmon|cod|tuna|mackerel|sardines?|prawns?|shrimps?|fish|bass|tilapia|steak|wings|anchov\w+)\b/],
  ['Bread', /\b(bread|sourdough|bagels?|muffins?|tortillas?|wraps?|pittas?|pitas?|buns?|rolls?|toast|baguettes?)\b/],
  ['Fridge', /\b(eggs?|egg whites?|milk|butter|yog\w*|cheese|cheddar|mozzarella|feta|halloumi|parmesan|cream|tofu|kefir|hummus|tzatziki)\b/],
  ['Frozen', /\bfrozen\b/],
]
const FIRST = [['Tins and cupboard', /\b(tinned|tins? of|(chicken|beef|vegetable|veg|fish|bone) (stock|broth)|fish sauce|oyster sauce|coconut milk|butter beans|peanut butter|egg noodles|olive oil|soy sauce|tomato (sauce|paste|puree)|chipotle peppers?)\b/], ['Herbs and spices', /\b(black pepper|white pepper|lemon pepper|salt|bouillon|\w+ seasoning)\b/], ['Fridge', /\b(soy milk|oat milk|almond milk)\b/], ['Fruit and veg', /\b(pomegranate seeds|green beans|spring onions?|bean sprouts|sweetcorn|(bell|red|green|yellow|orange|roasted|chilli) pepper)\b/]]
export const AISLE_ORDER = ['Fruit and veg', 'Meat and fish', 'Fridge', 'Bread', 'Tins and cupboard', 'Herbs and spices', 'Frozen', 'Added by you']
export const aisleOf = name => { const n = bare(name); return [...FIRST, ...AISLES].find(([, re]) => re.test(n))?.[0] || 'Fruit and veg' }

const nice = n => { const whole = Math.floor(n + 1e-6), part = n - whole, f = [[.125, '⅛'], [.25, '¼'], [1 / 3, '⅓'], [.5, '½'], [2 / 3, '⅔'], [.75, '¾']].find(([v]) => Math.abs(v - part) < .04)?.[1]; return part < .04 ? String(whole) : f ? `${whole || ''}${f}` : String(Math.round(n * 10) / 10) }
export function amountText(unit, n) {
  if (unit === 'g' || unit === 'ml') { const r = n >= 100 ? Math.ceil(n / 5) * 5 : Math.ceil(n); return r >= 1000 ? `${nice(r / 1000)}${unit === 'g' ? 'kg' : ' litres'}` : `${r}${unit}` }
  if (!unit) return nice(n > 3 ? Math.ceil(n - 1e-6) : Math.ceil(n * 2 - 1e-6) / 2)
  const many = n > 1 && !['tsp', 'tbsp'].includes(unit)
  return `${nice(n)} ${unit}${many ? (unit === 'bunch' || unit === 'pinch' ? 'es' : 's') : ''}`
}

// How much of a recipe to make: enough for everyone, today and in leftovers, in halves.
export function batches(row, rows, meal) {
  if (!meal?.serves) return 1 + leftoversOf(row, rows).length // no idea how far it goes, so once for each day
  const later = leftoversOf(row, rows).reduce((n, r) => n + r.people, 0)
  return Math.max(.5, Math.ceil(((row.people + later) / meal.serves) * 2 - 1e-6) / 2)
}
// Leftovers remember which cook they came from.
export const cookOf = row => `${row.day}/${row.slot}`
export const leftoversOf = (row, rows) => (row.kind === 'meal' ? rows.filter(r => r.kind === 'leftovers' && r.user_id === row.user_id && r.cooked === cookOf(row)) : [])

// Spices, oils and tins you had in last time are still in, until you say otherwise.
const LASTS = ['Tins and cupboard', 'Herbs and spices']
export function shoppingList(rows, meals, marks = [], earlier = [], fridge = []) {
  const items = {}, by = Object.fromEntries(meals.map(m => [m.id, m])), mark = Object.fromEntries(marks.map(m => [m.item_key, m])), kept = Object.fromEntries([...earlier].sort((a, b) => (a.week_start < b.week_start ? -1 : 1)).map(m => [m.item_key, m.have]))
  for (const row of rows) {
    const meal = row.kind === 'meal' && by[row.meal_id], times = meal ? batches(row, rows, meal) : 1
    // What's different on a day is bought for that day, even when the dish itself is left over.
    for (const line of [...((meal && meal.ingredients) || []), ...(row.extras || [])]) {
      const i = readLine(line), key = keyOf(i.name)
      if (!key || /^(water|ice|hot water|cold water|boiling water)$/.test(key)) continue
      const x = items[key] ||= { key, name: cap(i.name), aisle: aisleOf(i.name), units: {}, meals: new Set() }
      x.meals.add(row.title)
      if (i.amount) x.units[i.unit] = (x.units[i.unit] || 0) + i.amount * ((row.extras || []).includes(line) && meal && leftoversOf(row, rows).length ? 1 : times)
    }
  }
  const list = Object.values(items).map(x => {
    const u = { ...x.units }
    if (x.key === 'garlic' && u.clove && u.tsp) { u.clove += Math.ceil(u.tsp); delete u.tsp } // a clove is about a teaspoon
    if (u.tsp && u.tbsp) { u.tbsp += u.tsp / 3; delete u.tsp } else if (u.tsp >= 6) { u.tbsp = u.tsp / 3; delete u.tsp }
    return { key: x.key, name: x.name, aisle: x.aisle, units: u, amount: Object.entries(u).map(([k, n]) => amountText(k, n)).join(' and '), meals: [...x.meals], done: !!mark[x.key]?.done, have: mark[x.key] ? !!mark[x.key].have : (LASTS.includes(x.aisle) && !!kept[x.key]) || (!alwaysIn(x.name) && fridge.includes(stapleOf(x.name))) }
  })
  marks.filter(m => m.label).forEach(m => list.push({ key: m.item_key, id: m.id, name: m.label, aisle: 'Added by you', amount: '', meals: [], done: m.done, have: false, mine: true }))
  return AISLE_ORDER.map(aisle => ({ aisle, items: list.filter(i => i.aisle === aisle).sort((a, b) => a.name.localeCompare(b.name)) })).filter(a => a.items.length)
}

// ── Choosing ──
const RICE = /\brice\b(?! (paper|vinegar|noodle|wine))/i
// Cooked rice is the one thing not to keep: a day, whatever the card says.
export const keepsFor = meal => Math.min(meal.keeps_days ?? 2, (meal.ingredients || []).some(i => RICE.test(i)) ? 1 : 9)

// Every recipe that suits a slot and an energy, best first. When there are
// fewer than three, the next effort up is let in and stretched says so.
export function candidates({ slot, energy, meals, tastes = {}, counts = {}, day, mix = Math.random }) {
  const fits = meals.filter(m => (m.meals || []).includes(slot) && !tastes[m.id]?.never && !(tastes[m.id]?.skip_until > day))
  const want = ENERGY.find(e => e.id === energy).effort, order = energy === 'up' ? [3, 2, 1] : [1, 2, 3]
  let allowed = [...want], list = fits.filter(m => allowed.includes(m.effort))
  for (const e of order) if (list.length < 3 && !allowed.includes(e)) { allowed = [...allowed, e]; list = fits.filter(m => allowed.includes(m.effort)) }
  const score = m => (want.includes(m.effort) ? 10 : 0) + (tastes[m.id]?.favourite ? 2 : 0) + (energy === 'up' ? (counts[m.id] ? 0 : 2) : Math.min(counts[m.id] || 0, 4) * .5) + mix() * 3
  const scored = list.map(m => [score(m), m]).sort((a, b) => b[0] - a[0]).map(x => x[1])
  return { list: scored, stretched: scored.some(m => !want.includes(m.effort)) && list.filter(m => want.includes(m.effort)).length < 3 }
}

// Puts the rest of a big cook on the days after it, where there's room.
export function spread(row, meal, days, taken) {
  const out = []
  let spare = Math.floor((meal.serves || 0) / row.people) - 1
  for (let n = 1; n <= keepsFor(meal) && spare > 0; n++) {
    const next = iso(addDays(parseISO(row.day), n))
    if (!days.includes(next)) break
    if (taken(next, row.slot)) continue
    out.push({ ...row, extras: [], day: next, kind: 'leftovers', cooked: cookOf(row) }); spare--
  }
  return out
}

// ── Building a week ──
// Everything that suits a meal, the ones you like and choose most first.
export const optionsFor = ({ slot, effort, meals, tastes = {}, counts = {}, day }) => meals.filter(m => (m.meals || []).includes(slot) && (!effort || m.effort === effort) && !tastes[m.id]?.never && !(tastes[m.id]?.skip_until > day))
  .sort((a, b) => !!tastes[b.id]?.favourite - !!tastes[a.id]?.favourite || (counts[b.id] || 0) - (counts[a.id] || 0) || a.effort - b.effort || a.name.localeCompare(b.name))

// One pick is the same thing all week. More than one share the days, in runs,
// so each is cooked once and eaten while it's good.
export function shareDays(ids, days) {
  const out = Object.fromEntries(ids.map(id => [id, []]))
  days.forEach((d, i) => { if (ids.length) out[ids[Math.min(ids.length - 1, Math.floor((i * ids.length) / days.length))]].push(d) })
  return out
}

// How people cook. bulk is once for the whole week, few is again when it's past
// its best, and fresh is every time.
export const COOKS = [['bulk', 'All in one go'], ['few', 'Every few days'], ['fresh', 'Fresh each time']]
// The same dish on several days. extras is what's different on each day.
export function planDish({ meal, title, days, slot, userId, people = 1, cooks = 'few', extras = {} }) {
  let cook = null
  return [...days].sort().map(day => {
    const row = { user_id: userId, day, slot, kind: meal ? 'meal' : 'own', meal_id: meal?.id || null, title: meal?.name || title, people, extras: extras[day] || [] }
    if (meal && cook && (cooks === 'bulk' || (cooks === 'few' && differenceInCalendarDays(parseISO(day), parseISO(cook.day)) <= keepsFor(meal)))) return { ...row, kind: 'leftovers', cooked: cookOf(cook) }
    if (meal) cook = row
    return row
  })
}
// The big cook: the Sunday before, or the Monday. A week built later than that is cooked from its first day.
export const cookDay = (monday, on, from, first) => { const d = iso(addDays(parseISO(monday), on === 1 ? 0 : -1)); return d >= from ? d : first }
// Days that are too long after the cook for the fridge.
export const tooLate = (meal, cooked, days) => days.filter(d => differenceInCalendarDays(parseISO(d), parseISO(cooked)) > keepsFor(meal))
// What to make on cook day, and how much of it. Something made fresh each time is
// several cooks of the same dish, so it isn't part of this. Typed dishes are.
export function prepList(rows, meals, monday, on) {
  const cooked = r => r.cook_on || cookDay(monday, on, (r.created_at || '').slice(0, 10) || r.day, r.day), people = l => l.reduce((n, x) => n + x.people, 0)
  const dishes = rows.filter(r => r.kind === 'meal' && r.meal_id).map(r => ({ r, meal: meals.find(m => m.id === r.meal_id), all: [r, ...leftoversOf(r, rows)] }))
    .filter(x => x.meal && (x.all.length > 1 || rows.filter(y => y.kind === 'meal' && y.meal_id === x.r.meal_id).length === 1))
    .map(({ r, meal, all }) => ({ cooks: [r], id: cookOf(r), meal, name: meal.name, slot: r.slot, cooked: cooked(r), days: all.map(x => x.day), portions: people(all), late: tooLate(meal, cooked(r), all.map(x => x.day)) }))
  const typed = Object.values(rows.filter(r => r.kind === 'own').reduce((g, r) => { (g[`${r.slot}/${r.title}`] ||= []).push(r); return g }, {})).filter(l => l.length > 1)
    .map(l => ({ cooks: l, id: cookOf(l[0]), meal: null, name: l[0].title, slot: l[0].slot, cooked: cooked(l[0]), days: l.map(x => x.day), portions: people(l), late: tooLate({}, cooked(l[0]), l.map(x => x.day)) }))
  return [...dishes, ...typed].map(x => ({ ...x, late: x.late.sort() }))
}
// The day something in the week gets made. Null when what it came from has gone.
export function cookedOn(row, rows, meals, { cooks, on } = {}) {
  const cook = row.kind === 'leftovers' ? rows.find(r => r.kind === 'meal' && cookOf(r) === row.cooked) : row
  if (!cook) return row.cooked?.slice(0, 10) || null
  if (cook.cook_on) return cook.cook_on
  const monday = iso(startOfWeek(parseISO(cook.day), { weekStartsOn: 1 })), week = weekOf(monday)
  return (cooks === 'bulk' && prepList(rows.filter(r => week.includes(r.day)), meals, monday, on).find(x => x.slot === row.slot && x.days.includes(row.day))?.cooked) || cook.day
}
// The dishes of a big cook that falls on this day. On a Sunday that's next week's.
export function bigCook(rows, meals, { cooks, on } = {}, day) {
  if (cooks !== 'bulk') return []
  const monday = startOfWeek(parseISO(day), { weekStartsOn: 1 })
  return [monday, addDays(monday, 7)].flatMap(m => { const week = weekOf(iso(m)); return prepList(rows.filter(r => week.includes(r.day)), meals, iso(m), on) }).filter(x => x.cooked === day && x.days.some(d => d !== day)) // only tonight's dinner isn't a big cook
}
// A different dish on one day. If that day was the cook for others, the next of them becomes the cook.
export function swapDish({ row, rows, meal, day, userId }) {
  const now = { user_id: userId, day, slot: 'dinner', kind: 'meal', meal_id: meal.id, title: meal.name, extras: [], people: row?.people || 1, cooked: null, cook_on: null }
  const [next, ...rest] = row ? [...leftoversOf(row, rows)].sort((a, b) => a.day.localeCompare(b.day)) : []
  return [now, ...(next ? [{ ...next, kind: 'meal', cooked: null, cook_on: row.cook_on || null }, ...rest.map(r => ({ ...r, cooked: cookOf(next) }))] : [])]
}
export const SWITCHES = { breakfast: ['fruit', 'honey', 'nuts', 'toast'], lunch: ['wraps', 'salad', 'rice', 'couscous'], dinner: ['rice', 'wraps', 'noodles', 'pasta', 'salad'], snack: [] }
// "Chicken mince with wraps and salsa"
export const dishText = r => { const x = (r.extras || []).map(e => readLine(e).name.toLowerCase()); return `${r.title}${x.length ? ` with ${x.length > 1 ? `${x.slice(0, -1).join(', ')} and ${x.at(-1)}` : x[0]}` : ''}` }

// Last week again, in the places that are empty.
export const repeatWeek = (before, rows, days, userId) => before.map(r => ({ user_id: userId, day: iso(addDays(parseISO(r.day), 7)), slot: r.slot, kind: r.kind, meal_id: r.meal_id, title: r.title, extras: r.extras || [], people: r.people, ...(r.cooked && { cooked: `${iso(addDays(parseISO(r.cooked.slice(0, 10)), 7))}${r.cooked.slice(10)}` }) }))
  .filter(r => days.includes(r.day) && !rows.some(x => x.day === r.day && x.slot === r.slot))
  .filter((r, i, all) => r.kind !== 'leftovers' || all.some(x => x.kind === 'meal' && cookOf(x) === r.cooked)) // no leftovers without the cook

// Cooks in the last few days with some left to eat.
export function leftoversFor(day, slot, rows, meals) {
  const at = r => r.day + SLOTS.indexOf(r.slot), here = day + SLOTS.indexOf(slot)
  return rows.filter(r => r.kind === 'meal' && r.meal_id && at(r) < here).map(r => ({ row: r, meal: meals.find(m => m.id === r.meal_id) }))
    .filter(({ row, meal }) => meal && meal.serves > row.people * (1 + leftoversOf(row, rows).length))
    .filter(({ row, meal }) => differenceInCalendarDays(parseISO(day), parseISO(row.day)) <= keepsFor(meal))
    .filter(({ row }, i, all) => all.findLastIndex(x => x.row.meal_id === row.meal_id) === i).map(({ row, meal }) => ({ meal, cooked: cookOf(row) }))
}

// A rough effort from how long it takes and how much there is to do. She can change it.
export const guessEffort = ({ minutes, steps = [], ingredients = [] }) => {
  const n = (minutes || steps.length * 7 || 20) + ingredients.length * 1.5 + steps.length * 2
  return n < 42 ? 1 : n < 80 ? 2 : 3
}
export const tiktokId = link => link?.match(/tiktok\.com\/@[^/]+\/video\/(\d+)/)?.[1] || null
export const isLink = t => /^(https?:\/\/)?([\w-]+\.)+[a-z]{2,}(\/\S*)?$/i.test(t.trim())
export const timeText = m => (!m ? '' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} hr${m >= 120 ? 's' : ''}${m % 60 ? ` ${m % 60} min` : ''}`)
