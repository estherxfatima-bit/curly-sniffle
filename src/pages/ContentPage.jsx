import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { startOfWeek } from 'date-fns'
import '../weekly.css'
import '../finance.css'
import '../goals.css'
import '../food.css'
import '../wellness.css'
import '../content.css'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { useContent } from '../hooks/useContent'
import { useSave } from '../hooks/useSave'
import { iso } from '../lib/wellness'
import { fromParts, heading, inWeek, moved, readIdea, stages } from '../lib/content'
import Ring from '../components/ui/Ring'
import Board from '../components/content/Board'
import Plan from '../components/content/Plan'
import IdeaOpen from '../components/content/IdeaOpen'
import { NewSeries, Ways } from '../components/content/Ways'
import PillarsTab from '../components/content/PillarsTab'
import InspirationTab, { detectPlatform } from '../components/content/InspirationTab'
import IdeaDumpTab from '../components/content/IdeaDumpTab'
import BatchesTab from '../components/content/BatchesTab'
import ContentNumbers from '../components/content/ContentNumbers'
import PerformanceTab from '../components/content/PerformanceTab'
import IdeaGeneratorModal from '../components/content/IdeaGeneratorModal'
import FleshOutModal from '../components/content/FleshOutModal'
import MetricsModal from '../components/content/MetricsModal'

const TABS = [['board', 'Board'], ['calendar', 'Calendar'], ['saved', 'Saved for inspiration']]
const ALSO = [['topics', 'Topics'], ['batches', 'Film days'], ['numbers', 'What’s working'], ['list', 'Every idea in one list']]
const OLD = { Pillars: 'topics', Inspiration: 'saved', 'Idea Dump': 'list', Batches: 'batches', 'Production Pipeline': 'board', "What's working": 'numbers' }

// From an idea to posted, with the next thing to do at the top.
export default function ContentPage() {
  const { user } = useAuth(), c = useContent(user.id), { data: d, act, week, person } = c, { busy, note, run } = useSave(), [params, setParams] = useSearchParams(), asked = OLD[params.get('tab')] || params.get('tab')
  const tab = [...TABS, ...ALSO].some(t => t[0] === asked) ? asked : 'board', [open, setOpen] = useState(null), [did, setDid] = useState(null), [text, setText] = useState(''), [topic, setTopic] = useState(''), [now] = useState(() => new Date()), today = iso(now)
  const go = id => { setDid(null); if (d && !['saved'].includes(tab)) c.refresh(); setParams(id === 'board' ? {} : { tab: id }, { replace: true }) }
  const wanted = params.get('idea'), seen = useRef(null)
  useEffect(() => { if (wanted && d && seen.current !== wanted) { seen.current = wanted; if (d.ideas.some(i => i.id === wanted)) queueMicrotask(() => setOpen({ id: wanted })) } }, [wanted, d])
  if (c.loading) return <div className="wk mo co"><p className="wk-empty">{c.failed ? <>Your content didn’t load. <button className="wk-link" onClick={c.refresh}>Try again</button></> : 'Loading…'}</p></div>

  const done = inWeek(d.ideas, startOfWeek(now, { weekStartsOn: 1 })).length, one = open?.id && d.ideas.find(i => i.id === open.id), series = [...new Set(d.ideas.map(i => i.series).filter(Boolean))], close = () => setOpen(null)
  const KEYS = ['production_stage', 'status', 'posted_date', 'sent_on', 'needs'], was = i => Object.fromEntries(KEYS.map(k => [k, i[k]]))
  const change = async (i, patch, says) => { const before = was(i); await act.change(i.id, patch); setDid({ says, back: () => act.change(i.id, before) }) }
  const say = (i, to) => (to === 'posted' ? `${i.title} is posted.` : `${i.title} moved to ${stages(person).find(s => s[0] === to)[1]}.`)
  const move = (i, to) => change(i, moved(i, to, today), say(i, to))
  const add = e => {
    e.preventDefault()
    const { url, title } = readIdea(text)
    if (!url && !title) return
    run(async () => {
      if (title) { const [x] = await act.add([{ title, reference_url: url, pillar: topic || null }]); setDid({ says: `Added ${x.title}.`, open: x.id, back: () => act.remove(x.id) }) }
      else { const x = await act.inspire({ url, platform: detectPlatform(url), notes: '', tags: topic ? [topic] : [] }); setDid({ says: 'Saved for inspiration.', back: async () => { const { data, error } = await supabase.from('content_inspiration').delete().eq('id', x.id).select(); if (error || !data.length) throw new Error("That didn't save. Try again.") } }) }
      setText('')
    })
  }
  const last = i => run(async () => { const { data, error } = await supabase.from('ai_log').select('*').eq('id', i.last_flesh_out_id).maybeSingle(); if (error || !data) throw new Error('That one couldn’t be found.'); setOpen({ flesh: i, log: data }) })
  const counted = d.ideas.filter(i => i.status === 'Posted' && i.views != null).map(i => `"${i.title}" (pillar: ${i.pillar || 'none'}, format: ${i.format || 'none'}), views: ${i.views}, likes: ${i.likes ?? '?'}, comments: ${i.comments ?? '?'}, saves: ${i.saves ?? '?'}, shares: ${i.shares ?? '?'}`).join('\n')

  return (
    <div className="wk mo co">
      <header className="wk-head co-head"><div><p>Content, this week</p><h1>{heading(done, week)}</h1></div>{week > 0 && <Ring pct={Math.round((done / week) * 100)} size={118} text={`${done} of ${week}`} />}</header>
      <div className="wk-bar-top"><div role="tablist" aria-label="Content">{TABS.map(([id, name]) => <button key={id} type="button" role="tab" aria-selected={tab === id} aria-pressed={tab === id} onClick={() => go(id)}>{name}</button>)}</div><button type="button" className="wk-link" onClick={() => setOpen({ ways: true })}>{week ? `${week} a week, change` : 'Set how many a week'}</button></div>
      {note}
      {did && <p className="we-undo" role="status"><span>{did.says}</span>{did.open && <button type="button" className="wk-link" onClick={() => setOpen({ id: did.open })}>Open it</button>}<button type="button" className="wk-link" disabled={busy} onClick={() => run(async () => { await did.back(); setDid(null) })}>Undo</button></p>}
      {ALSO.some(t => t[0] === tab) && <div className="co-back"><button type="button" className="wk-link" onClick={() => go('board')}>Back to the board</button><h2>{ALSO.find(t => t[0] === tab)[1]}</h2></div>}

      {tab === 'board' && <Board d={d} person={person} now={now} today={today} onOpen={(i, at) => setOpen({ id: i.id, at })} onMove={move} onStep={change} onBatches={() => go('batches')}>
        <form className="wk-add co-add" onSubmit={add}><div><input aria-label="Add an idea" placeholder="Got an idea? Type it or paste a link" maxLength={600} value={text} onChange={e => setText(e.target.value)} /><button className="btn btn-career" disabled={busy || !text.trim()}>Add</button></div>
          <p>{text.trim() && <label>Topic <select value={topic} onChange={e => setTopic(e.target.value)}><option value="">None yet</option>{d.topics.map(t => <option key={t.id}>{t.name}</option>)}</select></label>}<button type="button" className="wk-link" onClick={() => setOpen({ ideas: true })}>Give me ideas</button><button type="button" className="wk-link" onClick={() => setOpen({ series: true })}>Start a series</button></p></form>
        </Board>}
      {tab === 'calendar' && <Plan d={d} person={person} today={today} act={act} onOpen={(i, at) => setOpen({ id: i.id, at })} onBatches={() => go('batches')} />}
      {tab === 'saved' && <InspirationTab onIdea={async item => { const [x] = await act.add([{ title: (item.notes || '').trim().slice(0, 200) || `Something like this ${item.platform} post`, reference_url: item.url, pillar: item.tags?.[0] || null }]); setOpen({ id: x.id }) }} />}
      {tab === 'topics' && <PillarsTab />}
      {tab === 'batches' && <BatchesTab />}
      {tab === 'numbers' && <><PerformanceTab /><ContentNumbers /></>}
      {tab === 'list' && <IdeaDumpTab />}
      <p className="we-also">Also here: {ALSO.filter(t => t[0] !== tab).map(([id, name]) => <button key={id} type="button" className="wk-link" onClick={() => { go(id); window.scrollTo(0, 0) }}>{name}</button>)}</p>

      {one && <IdeaOpen key={one.id} i={one} at={open.at} person={person} topics={d.topics} batches={d.batches} series={series} today={today} act={act} onMoved={(i, patch, to) => change(i, patch, say(i, to))} onFlesh={i => setOpen({ flesh: i })} onLast={last} onNumbers={i => setOpen({ numbers: i })} onDeleted={async i => { await act.remove(i.id); setDid({ says: `${i.title} deleted.`, back: () => act.add([i]) }) }} onClose={close} />}
      {open?.ways && <Ways week={week} person={person} onSave={c.saveWays} onClose={close} />}
      {open?.series && <NewSeries topics={d.topics} taken={series} onSave={(name, pillar, parts) => act.add(fromParts(name, parts).map(x => ({ ...x, pillar })))} onClose={close} />}
      {open?.ideas && <IdeaGeneratorModal pillars={d.topics.map(t => t.name)} pillarDefs={d.topics} performanceSummary={counted || null} onSave={x => act.add([{ title: x.title, pillar: x.pillar || null, format: x.format || null, hook: x.hook || null }])} onClose={close} />}
      {open?.flesh && <FleshOutModal idea={open.flesh} pillarDefs={d.topics} userId={user.id} savedLog={open.log} onSaved={c.refresh} onClose={() => setOpen({ id: open.flesh.id })} />}
      {open?.numbers && <MetricsModal idea={open.numbers} onSave={v => run(async () => { await act.change(open.numbers.id, { ...v, metrics_updated_at: new Date().toISOString() }); setOpen({ id: open.numbers.id }) })} onClose={() => setOpen({ id: open.numbers.id })} />}
    </div>
  )
}
