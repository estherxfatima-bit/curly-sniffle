import { useState } from 'react'
import { Beef, CookingPot, Drumstick, EggFried, Fish, Salad, Sandwich, Soup } from 'lucide-react'
import { EFFORT, SWITCHES, timeText } from '../../lib/food'
import { COST, costOf } from '../../lib/foodCost'
import { energyText } from '../../lib/foodMatch'

// What stands in when a recipe has no picture yet.
const LOOKS = [[/muffin|bagel|wrap|sandwich|toast|bread|burger/i, Sandwich, '#e9b98f'], [/soup|hotpot|broth|noodle|ramen/i, Soup, '#ecd595'], [/salmon|fish|cod|tuna|mackerel|prawn|shrimp|sardine/i, Fish, '#f0b79c'], [/egg|omelette/i, EggFried, '#efd79a'], [/salad|tofu|bean|veg|couscous|halloumi/i, Salad, '#c9d3a4'], [/chicken|turkey|wings/i, Drumstick, '#e0a084'], [/beef|steak|mince|lamb|taco|potato/i, Beef, '#dba66b'], [/chia|oat|yog|berry|pancake|banana/i, CookingPot, '#e3b9c4']]
export function Pic({ meal, name = meal?.name || '', size = 26, className = '' }) {
  if (meal?.image_url) return <span className={`fd-pic ${className}`}><img src={meal.image_url} alt="" loading="lazy" /></span>
  const [, Icon, colour] = LOOKS.find(([re]) => re.test(name)) || [0, CookingPot, '#dccdb0']
  return <span className={`fd-pic ${className}`} style={{ background: colour }} aria-hidden="true"><Icon size={size} strokeWidth={1.8} color="#3a2417" /></span>
}
export const Effort = ({ level }) => <span className="fd-effort"><i aria-hidden="true">{[1, 2, 3].map(n => <b key={n} className={n <= level ? 'on' : ''} />)}</i>{EFFORT[level]}</span>
export const Chips = ({ options, on, pick, label }) => <div className="fd-chips" role="group" aria-label={label}>{options.map(([id, name]) => <button type="button" key={id} aria-pressed={Array.isArray(on) ? on.includes(id) : on === id} onClick={() => pick(id)}>{name}</button>)}</div>

// What's different about a dish on one day: wraps, rice, anything you type.
export function Switch({ slot, meal, extras, busy, onChange }) {
  const [text, setText] = useState(''), list = [...new Set([...(meal?.extras || []), ...SWITCHES[slot], ...extras])], add = () => { const t = text.trim(); if (t) onChange([...new Set([...extras, t])]); setText('') }
  return (
    <div className="fd-switch">
      <div className="fd-chips" role="group" aria-label="What’s different">{list.map(x => <button type="button" key={x} disabled={busy} aria-pressed={extras.includes(x)} onClick={() => onChange(extras.includes(x) ? extras.filter(y => y !== x) : [...extras, x])}>{x}</button>)}</div>
      <input aria-label="Add something else" placeholder="Add something else, like salsa" maxLength={60} value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add() } }} onBlur={add} />
    </div>
  )
}

// "20 min, ££"
export const Facts = ({ meal, more }) => { const c = costOf(meal), energy = energyText(meal); return <>{energy && <small className="fd-kcal">{energy}</small>}<small>{[timeText(meal.minutes), more].filter(Boolean).join(', ')}{c && <span aria-label={`Cost ${c} of 3`}>{timeText(meal.minutes) || more ? ', ' : ''}{COST[c]}</span>}</small></> }
// The figures for one portion, when there are any.
const FIGURES = [['kcal', 'kcal', ''], ['protein', 'protein', 'g'], ['carbs', 'carbs', 'g'], ['fat', 'fat', 'g'], ['fibre', 'fibre', 'g']]
export const Nutrition = ({ meal }) => { const n = meal.nutrition || {}, on = FIGURES.filter(([k]) => n[k] != null); return on.length > 0 && <div className="fd-figures"><p>{on.map(([k, name, g]) => <span key={k}><b>{n[k]}{g}</b>{name}</span>)}</p><small>For one portion, from whoever made the recipe.</small></div> }
// The week's shop, roughly, against what you'd like to spend.
export const Rough = ({ cost, budget }) => { const r = Math.round(cost); return <>Roughly £{r} of shopping{budget ? (r > budget ? <b className="mo-danger">, about £{r - budget} over your £{budget}</b> : `, within your £${budget}`) : ''}</> }
