import { Beef, CookingPot, Drumstick, EggFried, Fish, Salad, Sandwich, Soup } from 'lucide-react'
import { EFFORT } from '../../lib/food'

// What stands in when a recipe has no picture yet.
const LOOKS = [[/muffin|bagel|wrap|sandwich|toast|bread|burger/i, Sandwich, '#e9b98f'], [/soup|hotpot|broth|noodle|ramen/i, Soup, '#ecd595'], [/salmon|fish|cod|tuna|mackerel|prawn|shrimp|sardine/i, Fish, '#f0b79c'], [/egg|omelette/i, EggFried, '#efd79a'], [/salad|tofu|bean|veg|couscous|halloumi/i, Salad, '#c9d3a4'], [/chicken|turkey|wings/i, Drumstick, '#e0a084'], [/beef|steak|mince|lamb|taco|potato/i, Beef, '#dba66b'], [/chia|oat|yog|berry|pancake|banana/i, CookingPot, '#e3b9c4']]
export function Pic({ meal, name = meal?.name || '', size = 26, className = '' }) {
  if (meal?.image_url) return <span className={`fd-pic ${className}`}><img src={meal.image_url} alt="" loading="lazy" /></span>
  const [, Icon, colour] = LOOKS.find(([re]) => re.test(name)) || [0, CookingPot, '#dccdb0']
  return <span className={`fd-pic ${className}`} style={{ background: colour }} aria-hidden="true"><Icon size={size} strokeWidth={1.8} color="#3a2417" /></span>
}
export const Effort = ({ level }) => <span className="fd-effort"><i aria-hidden="true">{[1, 2, 3].map(n => <b key={n} className={n <= level ? 'on' : ''} />)}</i>{EFFORT[level]}</span>
export const Chips = ({ options, on, pick, label }) => <div className="fd-chips" role="group" aria-label={label}>{options.map(([id, name]) => <button type="button" key={id} aria-pressed={Array.isArray(on) ? on.includes(id) : on === id} onClick={() => pick(id)}>{name}</button>)}</div>
