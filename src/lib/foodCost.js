// Rough costs, from typical UK supermarket prices. Good enough to tell a cheap
// week from a dear one, and never a promise. Each line is what it matches, the
// price of a pack, grams (or ml) in a pack, and grams in one.
import { AISLE_ORDER, aisleOf, readLine } from './food.js'

const PRICES = [
  [/olives/, 1.4, 160, 4], [/cheese triangles?/, 1.5, 140, 17], [/pak choi/, 1.2, 250, 120], [/bean sprouts/, .8, 300, 100],
  [/tinned|tins? of|sardine|anchov/, 1.2, 1, 1], [/mackerel/, 1.5, 1, 1], [/chickpeas?|butter beans|kidney beans|black beans|lentils?/, .8, 240, 240], [/coconut milk/, 1.2, 400, 400],
  [/(chicken|turkey) mince|ground (turkey|chicken)/, 4.2, 500, 500], [/beef mince|ground beef/, 5, 500, 500], [/chicken sausages?|sausages?|chipolatas?/, 3, 400, 60], [/wings/, 3, 1000, 90], [/chicken|turkey/, 5, 650, 160], [/steak|beef/, 6.5, 400, 200], [/lamb|pork/, 6, 500, 150], [/bacon|ham\b/, 2.2, 200, 30],
  [/smoked salmon/, 3.5, 100, 30], [/salmon/, 4.8, 240, 120], [/prawns?|shrimps?/, 3.5, 180, 12], [/cod|bass|tilapia|tuna|fish/, 4, 260, 130],
  [/egg noodles|noodles|pasta|orzo|spaghetti/, 1.3, 500, 80], [/rice paper/, 2, 200, 10], [/rice/, 1.8, 1000, 75], [/couscous|quinoa/, 1.4, 500, 60], [/oats/, 1.4, 1000, 50], [/chia/, 2.5, 250, 30],
  [/egg/, 2.9, 12 * 55, 55], [/tofu/, 2, 280, 280], [/halloumi/, 2.6, 225, 225], [/feta/, 1.6, 200, 200], [/cheese|cheddar|mozzarella|parmesan/, 2.6, 250, 60], [/yog/, 1.6, 500, 100], [/cream/, 1.5, 300, 50], [/milk|kefir/, 1.6, 1000, 200], [/butter/, 2.2, 250, 15], [/hummus|tzatziki/, 1.5, 200, 50],
  [/sourdough/, 2.8, 800, 50], [/bagel/, 1.8, 5, 1], [/muffin/, 1.2, 4, 1], [/wraps?|tortilla|pitt?a/, 1.4, 8, 1], [/bread|toast/, 1.4, 800, 40], [/buns?|rolls?/, 1.4, 6, 1],
  [/sweet potato/, 1.4, 1000, 250], [/potato/, 1.3, 1500, 200], [/spring onion/, .7, 8, 1], [/onion/, 1.1, 1000, 150], [/garlic/, .3, 10, 1], [/ginger/, .5, 100, 15], [/pepper|courgette|aubergine/, .7, 1, 1], [/avocado/, .9, 1, 1], [/tomato/, 1.1, 300, 60], [/cucumber|lettuce|cabbage|broccoli|cauliflower/, .9, 1, 1],
  [/spinach|kale|rocket|greens|leaves|salad/, 1.3, 150, 40], [/carrot/, .7, 1000, 80], [/mushroom/, 1.1, 250, 20], [/lemon|lime/, .35, 1, 1], [/coriander|parsley|mint|basil|dill|thyme|chives/, .65, 30, 30], [/berr(y|ies)|grapes|mango|pomegranate|fruit/, 2.2, 200, 100], [/banana|apple/, .25, 1, 1], [/chocolate|nuts|almonds?|cashews?|seeds/, 1.9, 150, 20],
]
const SPOON = { tsp: 5, tbsp: 15, cup: 200, handful: 40, slice: 45, pinch: 1, bunch: 30, block: 250, tin: 240 }
const CUPBOARD = /\b(oil|vinegar|sauce|honey|sugar|flour|stock|broth|paste|puree|purée|mustard|mayo\w*|ketchup|sriracha|mirin|syrup|breadcrumbs|panko|cornflour|cornstarch|tahini|harissa|bouillon|water|ice|seasoning|capers)\b/i
const priceOf = name => { const n = name.toLowerCase(); return aisleOf(name) === AISLE_ORDER[5] || (CUPBOARD.test(n) && !/coconut milk/.test(n)) ? null : PRICES.find(([re]) => re.test(n)) || [null, 1.2, 1, .5] }
// Something not in the list is never more than three packs, however it was counted.
const packs = (p, unit, n) => { const [known, , pack, one] = p; if (!known) return Math.min(3, unit === 'g' || unit === 'ml' ? n / 250 : n * one); return unit === 'pack' ? n : unit === 'g' || unit === 'ml' ? (pack <= 12 ? 1 : n / pack) : unit === 'tin' && pack === 1 ? n : (n * (unit ? (pack <= 12 ? one : SPOON[unit] || one) : one)) / pack }

// What one portion uses, in pounds.
export function portionCost(meal) {
  const lines = meal.ingredients || []
  if (!lines.length) return null
  const all = lines.reduce((sum, l) => { const i = readLine(l), p = priceOf(i.name); return sum + (p ? Math.min(3, i.amount ? packs(p, i.unit, i.amount) : .2) * p[1] : .05) }, 0)
  return all / Math.max(1, Number(meal.serves) || 1)
}
export const COST = { 1: '£', 2: '££', 3: '£££' }
// 1 is under about £1.50 a portion, 3 is over £3. Your own choice wins.
export function costOf(meal) { if (meal?.cost) return meal.cost; const c = meal && portionCost(meal); return c == null ? null : c < 1.5 ? 1 : c <= 3 ? 2 : 3 }

// What the shopping list comes to, in whole packs. Oils, sauces and spices aren't counted.
export function shopCost(aisles) {
  return aisles.flatMap(a => a.items).filter(i => !i.have && !i.mine).reduce((sum, i) => {
    const p = priceOf(i.name)
    if (!p) return sum
    const n = Object.entries(i.units || {}).reduce((t, [u, x]) => t + packs(p, u, x), 0)
    return sum + Math.max(1, Math.ceil(n - .15)) * p[1]
  }, 0)
}
