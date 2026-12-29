import { useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { EFFORT } from '../../lib/food'
import { COST } from '../../lib/foodCost'
import { GOOD_FOR, HEAT, MAINS, NO_FILTER, howMany } from '../../lib/foodMatch'
import { Chips } from './bits'

const flip = (list, id) => (list.includes(id) ? list.filter(x => x !== id) : [...list, id])
const ROWS = [['cost', 'Cost', Object.entries(COST).map(([n, t]) => [Number(n), t])], ['effort', 'Effort', Object.entries(EFFORT).map(([n, t]) => [Number(n), t])], ['main', 'Made with', MAINS], ['heat', 'Heat', HEAT], ['good', 'Good for', GOOD_FOR]]

// Every way to narrow the recipes, behind one button. Two in a row means either;
// everything in Good for has to be true.
export default function Filters({ value, onChange, found }) {
  const [open, setOpen] = useState(false), n = howMany(value)
  return (
    <div className="fd-filters">
      <p><button type="button" className="fd-filters-on" aria-expanded={open} onClick={() => setOpen(!open)}><SlidersHorizontal size={16} aria-hidden="true" />Filters{n ? ` (${n})` : ''}</button>{n > 0 && <><span role="status">{found} {found === 1 ? 'recipe' : 'recipes'}</span><button type="button" className="wk-link" onClick={() => onChange(NO_FILTER)}>Clear filters</button></>}</p>
      {open && <div>{ROWS.map(([key, name, options]) => <div className="fd-by" key={key}><span>{name}</span><Chips label={name} options={options} on={value[key]} pick={id => onChange({ ...value, [key]: flip(value[key], id) })} /></div>)}{value.good.length > 0 && <p className="wk-quiet">Calories and time only find recipes that have them. Protein, carbs and fibre go by the ingredients when there are no figures.</p>}</div>}
    </div>
  )
}
