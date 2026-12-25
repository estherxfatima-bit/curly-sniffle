import { useState } from 'react'
import { sanitizeAmountInput } from '../../lib/financeUtils'
import { exact, openDebts } from '../../lib/money'
import { num, useSave } from '../../hooks/useSave'

// Once a month: are these still right? Only the ones you change are saved.
export default function CheckIn({ data, money, onDone }) {
  const groups = [['What you owe', 'debts', openDebts(data.debts), 'current_balance'], ['Savings', 'savings', data.savings_accounts, 'current_balance'], ['Investments', 'investments', data.investments, 'current_value']].filter(g => g[2].length)
  const [now, setNow] = useState({}), { busy, note, run } = useSave()
  const save = e => { e.preventDefault(); run(async () => {
    for (const [, kind, list, field] of groups) for (const x of list) {
      const to = num(now[x.id]), was = Number(x[field])
      if (to == null || to === was) continue
      if (kind === 'debts') await money.setDebt(x, to); else await money.move(kind, x, Math.round((to - was) * 100) / 100, 'Monthly check-in')
      setNow(n => { const left = { ...n }; delete left[x.id]; return left })
    }
    await onDone()
  }) }
  return (
    <form onSubmit={save}>
      <p className="wk-quiet">Open your bank apps and change anything that’s moved. Leave the rest.</p>
      {groups.map(([title, kind, list, field]) => <section key={kind}><h3>{title}</h3>{list.map(x => <label className="mo-now" key={x.id}><span>{x.name}<small>{exact(x[field])} last time</small></span><span className="mo-unit"><i>£</i><input inputMode="decimal" aria-label={x.name} placeholder={String(Number(x[field]))} value={now[x.id] ?? ''} onChange={e => setNow({ ...now, [x.id]: sanitizeAmountInput(e.target.value) })} /></span></label>)}</section>)}
      {note}<button className="btn btn-career" disabled={busy}>{Object.values(now).some(Boolean) ? 'Save' : 'All still right'}</button>
    </form>
  )
}
