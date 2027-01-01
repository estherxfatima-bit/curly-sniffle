import { lazy, Suspense, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { format } from 'date-fns'
import '../weekly.css'
import '../finance.css'
import '../insights.css'
import { useAuth } from '../hooks/useAuth'
import { useInsights } from '../hooks/useInsights'
import { firstOf, headline, keyOf, shift, startOn } from '../lib/insights'
import Month from '../components/insights/Month'
import Year from '../components/insights/Year'
import Reflections from '../components/insights/Reflections'

const Charts = lazy(() => import('../components/insights/Charts'))
const TABS = [['month', 'Month'], ['year', 'Year'], ['reflections', 'Reflections']]

// Your month, looked back on: what you did, what stands out and one thing to do about it.
export default function InsightsPage() {
  const { user } = useAuth(), { data, failed, refresh } = useInsights(user.id), [now] = useState(() => new Date()), [params, setParams] = useSearchParams()
  const tab = TABS.some(t => t[0] === params.get('tab')) ? params.get('tab') : 'month', [month, setMonth] = useState(() => startOn(now)), [open, setOpen] = useState(false)
  const year = Number(month.slice(0, 4)), thisMonth = keyOf(now), name = k => format(firstOf(k), k.slice(0, 4) === month.slice(0, 4) ? 'MMMM' : 'MMMM yyyy')
  const go = id => setParams(id === 'month' ? {} : { tab: id }, { replace: true }), by = tab === 'year' ? 12 : 1
  // A year forward from last March can land after today.
  const next = shift(month, by) > thisMonth && by === 12 && year < now.getFullYear() ? thisMonth : shift(month, by), last = shift(month, -by), label = k => (tab === 'year' ? k.slice(0, 4) : name(k))

  if (!data) return <div className="wk in"><p className="wk-empty">{failed ? <>Your insights didn’t load. <button className="wk-link" onClick={refresh}>Try again</button></> : 'Loading…'}</p></div>
  return (
    <div className="wk mo in">
      <header className="wk-head in-head"><div><p>{tab === 'year' ? 'Your year' : format(firstOf(month), 'MMMM yyyy')}</p><h1>{tab === 'year' ? `${year}${year === now.getFullYear() ? ' so far' : ''}` : tab === 'reflections' ? 'What you wrote' : headline(data, month, now)}</h1></div></header>
      <div className="wk-bar-top">
        <div role="tablist" aria-label="Insights">{TABS.map(([id, say]) => <button key={id} type="button" role="tab" aria-selected={tab === id} aria-pressed={tab === id} onClick={() => go(id)}>{say}</button>)}</div>
        <button type="button" className="wk-link" onClick={() => setMonth(last)}>See {label(last)}</button>
        {next <= thisMonth && <button type="button" className="wk-link" onClick={() => setMonth(next)}>See {label(next)}</button>}
      </div>
      {tab === 'year' ? <Year d={data} year={year} now={now} /> : tab === 'reflections' ? <Reflections userId={user.id} month={month} /> : <Month key={month} userId={user.id} d={data} month={month} now={now} />}
      {tab !== 'reflections' && <section className="in-all">
        <button type="button" aria-expanded={open} onClick={() => setOpen(o => !o)}><b>All the charts</b><span>{open ? 'Close' : 'Open'}</span></button>
        {open && <Suspense fallback={<p className="wk-empty">Loading…</p>}><Charts /></Suspense>}
      </section>}
    </div>
  )
}
