import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import { sanitizeAmountInput } from '../../lib/financeUtils'

const KINDS = [['savings_account_id', 'savings_accounts', 'Savings', 'savings'], ['investment_id', 'investments', 'Investments', 'savings'], ['debt_id', 'debts', 'Debts', 'debts']]

// What a finance goal follows. value is { key, id, aim, needsAim }, or null when it follows nothing.
export default function FollowMoney({ userId, value, onChange }) {
  const [lists, setLists] = useState(null)
  useEffect(() => {
    let live = true
    Promise.all(KINDS.map(([, t]) => supabase.from(t).select('*').eq('user_id', userId).order('created_at'))).then(got => { if (live) setLists(got.map(r => r.data || [])) })
    return () => { live = false }
  }, [userId])
  if (!lists) return null
  const groups = KINDS.map(([key, table, name], i) => ({ key, table, name, rows: lists[i].filter(x => key !== 'debt_id' || !x.settled_at || x.id === value?.id) })).filter(g => g.rows.length)
  const pick = v => { const [key, id] = v.split(':'), g = groups.find(x => x.key === key), row = g?.rows.find(x => x.id === id); onChange(row ? { key, id, table: g.table, needsAim: key !== 'debt_id' && !(Number(row.target_amount) > 0), aim: '', name: row.name } : null) }
  return (
    <div className="form-group">
      <label htmlFor="gl-follow">What tracks it?</label>
      <select id="gl-follow" value={value ? `${value.key}:${value.id}` : ''} onChange={e => pick(e.target.value)}>
        <option value="">I’ll track it here</option>
        {groups.map(g => <optgroup key={g.key} label={g.name}>{g.rows.map(x => <option key={x.id} value={`${g.key}:${x.id}`}>{x.name}</option>)}</optgroup>)}
      </select>
      {value?.needsAim && <div className="gl-aim"><label htmlFor="gl-aim">How much are you aiming for? (£)</label><input id="gl-aim" inputMode="decimal" value={value.aim} onChange={e => onChange({ ...value, aim: sanitizeAmountInput(e.target.value) })} /></div>}
      <p className="gl-follow">{value ? 'It moves by itself when you update Finance, so there’s nothing to fill in here. A partner sees the percentage, never the amount.' : <>Pick one of these to have Finance track it for you. Not there yet? Add your <Link to="/finance?tab=savings">savings or investments</Link> or <Link to="/finance?tab=debts">a debt</Link> first.</>}</p>
    </div>
  )
}
