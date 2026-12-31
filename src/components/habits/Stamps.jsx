import { useState } from 'react'
import { STAMPS } from '../../lib/habitUtils'
import { Chips } from '../food/bits'
import { HabitPicture } from '../shared/Drawn'

const TREATS = ['A new book', 'Nails', 'A takeaway', 'A lazy morning'], OWN = 'Something else'

// Every tick adds a stamp. Fill the card and it's time for the treat you picked.
export default function Stamps({ card, habits, treat, busy, onTreat, onHad }) {
  const [picking, setPicking] = useState(false), [own, setOwn] = useState(null), { on, waiting, left } = card, choosing = picking || !treat
  const pick = async t => { if (await onTreat(t)) { setPicking(false); setOwn(null) } }
  return (
    <article className={`mo-card hb-card ${waiting ? 'full' : ''}`}>
      <header><h2>{waiting ? (treat ? `Your card’s full. Time for: ${treat.toLowerCase()}` : 'Your card’s full. Pick your treat') : `${left} more for your treat`}</h2>
        {treat && !picking && <button type="button" className="wk-link" onClick={() => setPicking(true)}>{waiting ? 'Swap it' : treat}</button>}</header>
      {choosing && <div className="hb-treat">{own === null ? <Chips label="Your treat" options={[...TREATS, OWN].map(t => [t, t])} on={treat} pick={t => (t === OWN ? setOwn('') : pick(t))} />
        : <form onSubmit={e => { e.preventDefault(); if (own.trim()) pick(own.trim()) }}><input autoFocus aria-label="Your treat" maxLength={40} placeholder="What would feel like a treat?" value={own} onChange={e => setOwn(e.target.value)} /><button className="btn btn-career" disabled={busy || !own.trim()}>Save</button><button type="button" className="wk-link" onClick={() => setOwn(null)}>Back</button></form>}</div>}
      <div className="hb-stamps" role="img" aria-label={`${on.length} of ${STAMPS} stamps`}>{Array.from({ length: STAMPS }, (_, i) => { const l = on[i]; return <i key={i} className={l ? 'on' : ''}>{l && <HabitPicture emoji={habits.find(h => h.id === l.habit_id)?.emoji} size={34} />}</i> })}</div>
      {waiting ? <button type="button" className="btn btn-career" disabled={busy || !treat} onClick={onHad}>I’ve had it, start a new card</button> : <p className="wk-quiet">Every tick adds a stamp. They never come off, even after a break.</p>}
    </article>
  )
}
