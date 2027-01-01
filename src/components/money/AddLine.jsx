import { useState } from 'react'
import { VARIABLE_CATS } from '../../lib/financeUtils'
import { day, exact, guessCategory, readLine, usuals } from '../../lib/money'
import { useSave } from '../../hooks/useSave'
import { Pick } from './bits'
import { Spend } from './Spend'

// One line for everything: "Coffee 3.50".
export default function AddLine({ data, money, onUpload, onWait }) {
  const { add, remove } = money, [more, setMore] = useState(null)
  const [mode, setMode] = useState(null) // null = just the two choices, 'manual' = typing one in
  const [text, setText] = useState('')
  const [cat, setCat] = useState(null)
  const [last, setLast] = useState(null)
  const { busy, note, run } = useSave()
  const line = readLine(text), guess = cat || guessCategory(line.name, data.variable_expenses, data.expense_category_rules), often = usuals(data.variable_expenses)
  const put = (row, after) => run(async () => { setLast(await add('variable_expenses', row)); after?.() })
  const save = e => { e.preventDefault(); if (line.amount) put({ name: line.name || guess, amount: line.amount, category: guess, date: line.date }, () => { setText(''); setCat(null) }) }
  const today = day(new Date()), logged = data.variable_expenses.some(v => v.date === today)
  const row = more && data.variable_expenses.find(v => v.id === more)
  if (row) return <div className="mo-in mo-after"><h3>{row.name}, {exact(row.amount)}</h3><Spend v={row} all={data.variable_expenses} money={money} onClose={() => { setMore(null); setLast(null) }} /></div>

  if (mode !== 'manual') {
    return (
      <div className="wk-add mo-add">
        <div className="flex gap-2 wrap">
          <button type="button" className="btn btn-career" onClick={() => setMode('manual')}>+ Add a transaction</button>
          <button type="button" className="btn btn-ghost" onClick={onUpload}>Import a bank statement or screenshot</button>
        </div>
      </div>
    )
  }

  return (
    <form className="wk-add mo-add" onSubmit={save}>
      <div><input autoFocus aria-label="What you spent, and how much" placeholder="Coffee 3.50" value={text} enterKeyHint="done" onChange={e => { setText(e.target.value); setLast(null) }} /><button className="btn btn-career" disabled={!line.amount || busy}>Add</button>{!text.trim() && !last && <button type="button" className="wk-link" onClick={() => setMode(null)}>Cancel</button>}</div>
      {text.trim() ? <div className="wk-fields">
        <Pick label="Category" value={guess} onChange={setCat} options={VARIABLE_CATS} on />
        {line.amount ? <>{line.date !== today && <span className="wk-quiet">Yesterday</span>}<button type="button" className="wk-link" onClick={() => run(async () => { await onWait({ name: line.name || guess, amount: line.amount, category: guess }); setText(''); setCat(null) })}>Not bought yet? Wait 48 hours</button></> : <span className="wk-quiet">Add how much, like “{line.name} 3.50”</span>}
      </div> : <div className="wk-fields mo-usual">
        {last ? <p>Added {last.name}, {exact(last.amount)}, to {last.category}. <button type="button" className="wk-link" onClick={() => run(async () => { await remove('variable_expenses', last.id); setLast(null) })}>Undo</button> <button type="button" className="wk-link" onClick={() => setMore(last.id)}>Split it, or put it in a pot</button></p>
          : often.map(u => <button type="button" key={u.name} disabled={busy} onClick={() => (u.amount ? put({ ...u, date: today }) : (setText(`${u.name} `), setCat(u.category), document.querySelector('.mo-add input')?.focus()))}>{u.name}{u.amount ? ` ${exact(u.amount)}` : ''}</button>)}
        {!logged && !last && <button type="button" onClick={() => put({ name: 'No spend day', amount: 0, category: 'Other', date: today })}>Nothing spent today</button>}
      </div>}
      {note}
    </form>
  )
}
