import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { ENERGY, SLOTS, cap } from '../../lib/food'
import { Side } from '../money/bits'
import { Chips } from './bits'

const flip = (list, id) => (list.includes(id) ? list.filter(x => x !== id) : [...list, id])
export default function Fill({ days, today, onGo, onClose }) {
  const [energy, setEnergy] = useState(null), [slots, setSlots] = useState(['breakfast', 'lunch', 'dinner']), [low, setLow] = useState([]), ahead = days.filter(d => d >= today)
  return (
    <Side title="Fill my week" onClose={onClose}>
      <div className="fd-fill">
        <h3>How’s your energy this week?</h3>
        <div className="fd-energy" role="group" aria-label="Energy">{ENERGY.map(e => <button type="button" key={e.id} aria-pressed={energy === e.id} onClick={() => setEnergy(e.id)}><b>{e.name}</b><span>{e.says}</span></button>)}</div>
        {energy && energy !== 'low' && <><h3>Any days you’ll be tired?</h3><Chips label="Low energy days" options={ahead.map(d => [d, format(parseISO(d), 'EEE')])} on={low} pick={d => setLow(l => flip(l, d))} /></>}
        <h3>Which meals?</h3>
        <Chips label="Meals" options={SLOTS.map(s => [s, cap(s)])} on={slots} pick={s => setSlots(l => flip(l, s))} />
        <button type="button" className="btn btn-career" disabled={!energy || !slots.length} onClick={() => onGo({ energy, slots, lowDays: energy === 'low' ? [] : low })}>Show me a week</button>
        <p className="wk-quiet">Only empty places get filled, and nothing’s saved until you say so.</p>
      </div>
    </Side>
  )
}
