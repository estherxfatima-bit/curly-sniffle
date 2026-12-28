import { useState } from 'react'
import { useSave } from '../../hooks/useSave'
import { Side } from '../money/bits'

const WAYS = [[true, 'We eat together', 'One week you can both change, with one shopping list'], [false, 'We eat separately', 'Your own weeks, with a joint shopping list']]
const Ways = ({ on, pick, busy }) => <div className="fd-energy" role="group" aria-label="How you eat">{WAYS.map(([v, name, says]) => <button type="button" key={name} disabled={busy} aria-pressed={on === v} onClick={() => pick(v)}><b>{name}</b><span>{says}</span></button>)}</div>

export default function Share({ data, me, call, tell, onClose }) {
  const { group, team, names, partners } = data, { busy, note, run } = useSave(), [together, setTogether] = useState(true), [sure, setSure] = useState(false)
  const others = team.filter(m => m.user_id !== me), free = partners.filter(id => !team.some(m => m.user_id === id)), name = id => names[id] || 'Your partner'
  const ask = id => run(async () => { await call('food_ask', { p_user: id, p_together: group ? group.together : together }); tell(id, mine => ({ type: 'food_share', title: `${mine} wants to plan food with you`, body: 'Have a look and accept or say no', link: '/wellness/food', source_id: `food:${id}:${Date.now()}` })) })
  return (
    <Side title="Plan with a partner" onClose={onClose}>
      <div className="fd-fill">
        {note}
        {group ? <>
          <div className="fd-people">{others.map(m => <p key={m.user_id}><span>{name(m.user_id)}</span><small>{m.joined ? 'Planning with you' : 'Hasn’t answered yet'}</small></p>)}</div>
          <h3>How you eat</h3><Ways on={group.together} busy={busy} pick={v => run(() => call('food_mode', { p_together: v }))} />
          <p className="wk-quiet">They can see your recipes, but only you can change them. Your favourites and what you’ve hidden stay private.</p>
        </> : <><h3>How do you eat?</h3><Ways on={together} pick={setTogether} /></>}
        {free.length > 0 && <><h3>{group ? 'Add someone' : 'Who with?'}</h3><div className="fd-asks">{free.map(id => <button type="button" className="btn btn-career" key={id} disabled={busy} onClick={() => ask(id)}>Ask {name(id)}</button>)}</div></>}
        {!group && !free.length && <p className="wk-quiet">Add a partner on the Partners page first.</p>}
        {group && (sure ? <p className="fd-stop"><button type="button" className="wk-link mo-danger" disabled={busy} onClick={() => run(async () => { await call('food_leave', {}); onClose() })}>Yes, stop sharing</button><span className="wk-quiet">{group.created_by === me ? 'You keep the week and the list.' : `${name(group.created_by)} keeps the shared week. You go back to your own.`}</span></p> : <button type="button" className="wk-link" onClick={() => setSure(true)}>Stop planning together</button>)}
      </div>
    </Side>
  )
}
