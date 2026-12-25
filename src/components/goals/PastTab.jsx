import { useState } from 'react'
import { format } from 'date-fns'
import { QS, inQuarter, order, progressOf, quarterNow, spanOf } from '../../lib/goals'
import { useSave } from '../../hooks/useSave'

// Every quarter so far, newest first, each with its goals and wins.
export default function PastTab({ all, go, goYear, add, remove }) {
  const now = quarterNow(), [text, setText] = useState(''), [open, setOpen] = useState(`${now.q} ${now.year}`), { run, note, busy } = useSave()
  const list = [...new Set(all.goals.filter(g => g.quarter !== 'Year').map(g => `${g.quarter} ${g.year}`).concat(all.wins.map(w => w.quarter), `${now.q} ${now.year}`))]
    .map(k => ({ k, q: k.slice(0, 2), year: Number(k.slice(3)) })).filter(x => QS.includes(x.q) && x.year && order(x) <= order(now)).sort((a, b) => order(b) - order(a))
  const years = [...new Set(list.map(x => x.year))]
  return (
    <div className="gl-past">
      <form className="wk-add" onSubmit={e => { e.preventDefault(); run(async () => { await add('quarterly_wins', { quarter: `${now.q} ${now.year}`, text: text.trim() }); setText('') }) }}><div><input aria-label="A win" placeholder="Something that went well" maxLength={300} value={text} onChange={e => setText(e.target.value)} /><button className="btn btn-career" disabled={!text.trim() || busy}>Add win</button></div></form>
      {note}
      {years.map(y => <section key={y}>
        <header><h2>{y}</h2><button className="wk-link" onClick={() => goYear(y)}>See the whole year</button></header>
        {list.filter(x => x.year === y).map(x => {
          const goals = inQuarter(all.goals, x), p = goals.map(g => progressOf(g, all)), done = p.reduce((s, a) => s + a.done, 0), total = p.reduce((s, a) => s + a.total, 0), wins = all.wins.filter(w => w.quarter === x.k).reverse(), on = open === x.k
          return (
            <article key={x.k}>
              <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : x.k)}><b>{spanOf(x.q)}</b><span>{[goals.length && `${goals.length} goal${goals.length === 1 ? '' : 's'}`, total && `${done} of ${total} milestones`, wins.length && `${wins.length} win${wins.length === 1 ? '' : 's'}`].filter(Boolean).join(', ') || 'Nothing here'}</span></button>
              {total > 0 && <div className="gl-blocks plain" aria-hidden="true"><i><b style={{ width: `${(done / total) * 100}%` }} /></i></div>}
              {on && <div className="gl-in">
                {goals.length > 0 && <p><button className="wk-link" onClick={() => go(x)}>Open these goals</button></p>}
                {wins.map(w => <div className="gl-win" key={w.id}><p>{w.text}<small>{format(new Date(w.created_at), 'd MMMM')}</small></p><button className="wk-link" aria-label={`Delete the win: ${w.text}`} disabled={busy} onClick={() => window.confirm('Delete this win?') && run(() => remove('quarterly_wins', w.id))}>Delete</button></div>)}
                {!wins.length && <p className="wk-quiet">No wins saved for these three months.</p>}
              </div>}
            </article>
          )
        })}
      </section>)}
    </div>
  )
}
