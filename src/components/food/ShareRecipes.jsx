import { useSave } from '../../hooks/useSave'
import { Side } from '../money/bits'

// Who can see your recipes. Nothing else on the Food page is shared by this.
export default function ShareRecipes({ data, me, food, tell, onClose }) {
  const { busy, note, run } = useSave(), count = data.meals.filter(m => m.user_id === me).length, name = id => data.names[id] || 'Your partner'
  const share = id => run(async () => { await food.shareRecipes(id, true); tell(id, mine => ({ type: 'food_share', title: `${mine} shared ${count} recipe${count === 1 ? '' : 's'} with you`, body: 'Have a look, and save your own copy of any you like', link: '/wellness/food?tab=recipes', source_id: `recipes:${id}:${Date.now()}` })) })
  return (
    <Side title="Share my recipes" onClose={onClose}>
      <div className="fd-fill">
        {note}
        <p className="wk-quiet">They can look at your recipes and save their own copies. They can’t change yours, and they won’t see your week, your shopping list or your favourites.</p>
        {data.partners.length ? <div className="fd-people">{data.partners.map(id => {
          const together = data.joined.includes(id), on = data.viewers.includes(id)
          return <p key={id}><span>{name(id)}{(together || on) && <small>{together ? 'Sees them already, as you plan food together' : 'Can see your recipes'}</small>}</span>{!together && (on ? <button type="button" className="wk-link" disabled={busy} onClick={() => run(() => food.shareRecipes(id, false))}>Stop sharing</button> : <button type="button" className="btn btn-career" disabled={busy} onClick={() => share(id)}>Share</button>)}</p>
        })}</div> : <p className="wk-quiet">Add a partner on the Partners page first.</p>}
      </div>
    </Side>
  )
}
