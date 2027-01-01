import { keyOf, yearOf } from '../../lib/insights'
import Bars from './Bars'

// The same things, a whole year at a time.
export default function Year({ d, year, now }) {
  const keys = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`)
  return <div className="in-grid">{yearOf(d, year, now).map(r => (
    <article key={r.id} className="in-card"><header><p><b>{r.total}</b> {r.unit}</p></header>{r.says && <h2>{r.says}</h2>}
      {r.list.some(n => n) ? <Bars wide keys={keys} values={r.list} at={keyOf(now)} money={r.id === 'money'} what={r.unit} /> : <p className="wk-quiet">Nothing logged in {year}.</p>}</article>
  ))}</div>
}
