// What a recipe is good for, and how much of it you've already got in.
import { aisleOf, keyOf, readLine } from './food.js'

// "Red onion" and "onion" are the same thing when you're looking in the fridge.
const SAME = [
  [/coconut milk/, 'coconut milk'], [/(oat|soy|soya|almond) milk|^(whole |semi-skimmed )?milk$/, 'milk'], [/peanut butter/, 'peanut butter'], [/almond butter/, 'almond butter'], [/butter beans/, 'butter beans'], [/sweet potato/, 'sweet potatoes'], [/potato/, 'potatoes'], [/spring onion/, 'spring onions'], [/onion|shallot/, 'onions'], [/cottage cheese/, 'cottage cheese'], [/cream cheese/, 'cream cheese'], [/coconut yog/, 'coconut yogurt'], [/yog(h)?urt|skyr/, 'yogurt'],
  [/chicken mince/, 'chicken mince'], [/turkey mince/, 'turkey mince'], [/pork mince/, 'pork mince'], [/beef mince|minced beef|ground beef/, 'beef mince'], [/sausage|chipolata/, 'sausages'], [/bacon/, 'bacon'], [/pepperoni/, 'pepperoni'], [/chicken/, 'chicken'], [/beef|steak/, 'beef'], [/smoked salmon/, 'smoked salmon'], [/salmon/, 'salmon'], [/prawn|shrimp/, 'prawns'], [/tuna/, 'tuna'], [/sardine/, 'sardines'], [/mackerel/, 'mackerel'], [/tofu/, 'tofu'],
  [/rice paper/, 'rice paper'], [/noodle|vermicelli/, 'noodles'], [/\brice\b/, 'rice'], [/orzo/, 'orzo'], [/pasta|fusilli|spaghetti|penne/, 'pasta'], [/\boats?\b/, 'oats'], [/\beggs?\b/, 'eggs'], [/sun-?dried tomato/, 'sun-dried tomatoes'], [/(tinned|chopped|tin of) tomato/, 'tinned tomatoes'], [/tomato sauce|marinara|passata/, 'tomato sauce'], [/tomato/, 'tomatoes'], [/chill?i(es)?$|jalape/, 'chillies'], [/pepper/, 'peppers'], [/spinach/, 'spinach'], [/lettuce|leaves|rocket/, 'salad leaves'], [/cabbage/, 'cabbage'], [/lentil/, 'lentils'], [/chickpea/, 'chickpeas'], [/mushroom/, 'mushrooms'], [/coriander/, 'coriander'], [/parsley/, 'parsley'],
  [/lemongrass/, 'lemongrass'], [/lemon/, 'lemons'], [/lime/, 'limes'], [/blueberr/, 'blueberries'], [/raspberr/, 'raspberries'], [/sweetcorn|\bcorn\b/, 'sweetcorn'], [/tortilla chips/, 'tortilla chips'], [/wraps?\b|tortilla/, 'wraps'], [/pitt?a/, 'pitta'], [/bagel/, 'bagels'], [/muffin/, 'English muffins'], [/bread(?!crumb)|sourdough|toast/, 'bread'], [/carrot/, 'carrots'], [/cucumber/, 'cucumber'], [/avocado/, 'avocado'], [/garlic/, 'garlic'], [/ginger/, 'ginger'], [/broccoli/, 'broccoli'], [/olives/, 'olives'], [/plantain/, 'plantain'], [/banana/, 'bananas'], [/anchov/, 'anchovies'], [/radish/, 'radishes'], [/cashew/, 'cashews'], [/\bdates?$/, 'dates'], [/crouton/, 'croutons'], [/bulgur/, 'bulgur wheat'], [/chives?$/, 'chives'], [/nori|seaweed/, 'nori'], [/bean ?sprouts/, 'bean sprouts'], [/cheddar/, 'cheddar'],
]
// Things most kitchens have, so a recipe is never held back by them.
const ALWAYS = /\b(oil|vinegar|sauce|honey|sugar|sweetener|stock|broth|paste|puree|mustard|mayo\w*|ketchup|sriracha|mirin|syrup|cornflour|cornstarch|flour|baking powder|yeast|vanilla|cocoa|seasoning|bouillon|water|salt|stevia|gochujang|gochugaru|sofrito|spices?|sazon|relish|mixed herbs|nutmeg|sage|sesame seeds|cooking wine|chilli crisp|curry powder|powder|flakes|breadcrumbs|panko|capers)\b/
const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
export const stapleOf = name => { const n = plain(name); return SAME.find(([re]) => re.test(n))?.[1] || keyOf(name) }
export const alwaysIn = name => { const n = plain(name); return (!/tomato sauce|marinara|passata/.test(n) && ALWAYS.test(n)) || aisleOf(name) === 'Herbs and spices' }
const mains = meal => [...new Set((meal.ingredients || []).map(l => readLine(l).name).filter(n => n && !alwaysIn(n)).map(stapleOf))]

// How far what's in goes towards a recipe.
export function covers(meal, fridge) { const all = mains(meal); return { all: all.length, got: all.filter(x => fridge.includes(x)), need: all.filter(x => !fridge.includes(x)) } }
export const byFridge = (meals, fridge) => meals.map(m => [covers(m, fridge), m]).filter(([c]) => c.got.length).sort(([a], [b]) => b.got.length / b.all - a.got.length / a.all || a.need.length - b.need.length).map(x => x[1])
// What to offer in the list to tick: whatever your recipes use most, by aisle.
export function pantry(meals, fridge) {
  const n = {}, aisles = {}
  for (const m of meals) for (const x of mains(m)) n[x] = (n[x] || 0) + 1
  for (const x of fridge) n[x] ||= 0
  Object.entries(n).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).forEach(([x]) => (aisles[aisleOf(x)] ||= []).push(x))
  return ['Fruit and veg', 'Meat and fish', 'Fridge', 'Bread', 'Tins and cupboard', 'Frozen'].filter(a => aisles[a]).map(a => [a, aisles[a]])
}

// ── What it's good for ──
const MEAT = /\b(chicken|beef|turkey|pork|lamb|mince|sausages?|chipolatas?|bacon|ham|pepperoni|salmon|cod|tuna|mackerel|sardines?|prawns?|shrimps?|fish|bass|steak|wings|anchov\w+|bone broth|oyster sauce|bouillon)\b/
const PROTEIN = /\b(chicken|beef|turkey|pork|lamb|mince|salmon|cod|tuna|mackerel|sardines?|prawns?|shrimps?|steak|tofu|cottage cheese|skyr)\b/
const CARBS = /\b(rice(?! (vinegar|wine))|pasta|fusilli|spaghetti|orzo|noodles?|vermicelli|potato(es)?|bread|breadcrumbs|sourdough|toast|crackers|croutons|wraps?|tortillas?|bagels?|muffins?|buns?|pitt?as?|wrappers|oats?|couscous|quinoa|bulgur|grains|plantains?|bananas?|dates|granola|lentils?|chickpeas?|beans(?! sprouts)|flour|maple syrup)\b/
const FIBRE = /\b(lentils?|chickpeas?|butter beans|black beans|kidney beans|oats?|chia|bulgur|quinoa|wholegrain|wholemeal|edamame)\b/
export const GOOD_FOR = [['protein', 'High protein'], ['carbs', 'Low carb'], ['fibre', 'High fibre'], ['veg', 'No meat or fish']]
const light = m => !(m.meals || []).some(s => s === 'lunch' || s === 'dinner')
// The recipe's own figures come first. Without them it goes by what's in it.
export function isGoodFor(meal, id) {
  const n = meal.nutrition || {}, text = (meal.ingredients || []).map(l => plain(l).replace(/kelp noodles|cornflour|(chicken|beef|vegetable) (stock|seasoning)( seasoning)?/g, id === 'veg' ? '$&' : '')).join('\n')
  if (!text && id !== 'protein') return false
  if (id === 'veg') return !MEAT.test(text)
  if (id === 'protein') return n.protein != null ? n.protein >= (light(meal) ? 15 : 25) : PROTEIN.test(text)
  if (id === 'carbs') return n.carbs != null ? n.carbs <= 20 : !CARBS.test(text)
  return n.fibre != null ? n.fibre >= 8 : FIBRE.test(text)
}
export const fits = (meal, ids) => ids.every(id => isGoodFor(meal, id))
// "464 kcal, 53g protein"
export const energyText = m => [m?.nutrition?.kcal && `${m.nutrition.kcal} kcal`, m?.nutrition?.protein && `${m.nutrition.protein}g protein`].filter(Boolean).join(', ')
