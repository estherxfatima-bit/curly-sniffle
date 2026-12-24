import { useEffect, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { ArrowLeft, Check, Lock, SquarePen, Sparkles, Star } from 'lucide-react'
import { RESOURCE_TYPES, doneOf, inOrder, stateOf, table, webLink, write } from '../../lib/learning'
import { useSteps } from '../../hooks/useSteps'
import Board from './Board'
import BoardPeek from './BoardPeek'
import NotePage from './NotePage'
import PlanPanel from './PlanPanel'
import Reading from './Reading'
import SectionTabs from './SectionTabs'
import TopicFolder from './TopicFolder'
import TrackForm from './TrackForm'
import Writing from './Writing'

const LOOSE = 'loose'

export default function TrackPage({ track, topics, onSwitch, goals, aiEnabled, userId, openStep, view, onView, cover, onCover, onBack, onChange, onDelete }) {
  const [data, setData] = useState(null)
  const [files, setFiles] = useState([])
  const [open, setOpen] = useState(openStep || null) // what you picked; otherwise a sensible one shows
  const [usual, setUsual] = useState(null)
  const [editing, setEditing] = useState(false)
  const [planning, setPlanning] = useState(false)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState(undefined) // undefined until you pick a section
  const [fresh, setFresh] = useState(null) // an entry just made, ready to be named

  async function load() {
    const [steps, modules, resources] = await Promise.all([
      write(table('steps').select('*').eq('track_id', track.id)),
      write(table('modules').select('*').eq('track_id', track.id).order('sort_order')),
      write(table('resources').select('*').eq('track_id', track.id).order('created_at')),
    ])
    if (steps.length) setFiles(await write(table('attachments').select('*').in('step_id', steps.map(s => s.id)).order('created_at')))
    const list = inOrder(steps)
    setUsual(u => u || (list.find(s => s.status !== 'Done') || list.at(-1))?.id || null)
    setData({ steps: list, modules, resources })
  }
  useEffect(() => {
    let live = true
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load().catch(() => live && setProblem("This didn't load. Check your connection and refresh the page."))
    return () => { live = false }
  }, [track.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const steps = data?.steps || [], modules = data?.modules || []
  const setSteps = fn => setData(d => ({ ...d, steps: fn(d.steps) }))
  const sectionOf = s => modules.some(m => m.id === s.module_id) ? s.module_id : null
  const { update, remove, move } = useSteps(steps, setSteps, setProblem, sectionOf)

  async function addStep(title, module_id = null, notes = null) {
    const sort_order = Math.max(-1, ...data.steps.map(s => s.sort_order)) + 1
    try {
      const step = await write(table('steps').insert({ track_id: track.id, title, module_id, notes, sort_order }).select().single())
      setProblem(''); setSteps(l => [...l, step]); setTab(module_id); setOpen(step.id)
      return step
    } catch (e) { setProblem(e.message); throw e }
  }
  async function newEntry() {
    if (busy) return
    setBusy(true)
    try { setFresh((await addStep('Untitled', cur)).id) } catch { /* the reason shows at the top */ }
    setBusy(false)
  }
  async function saveTrack(patch) { await write(table('tracks').update(patch).eq('id', track.id)); onChange(patch); setEditing(false) }
  async function saveLoose(notes_text) { await write(table('tracks').update({ notes_text }).eq('id', track.id)); onChange({ notes_text }) }

  async function addPlan({ steps: planned, modules: parts, resources }) {
    const from = Math.max(-1, ...data.steps.map(s => s.sort_order)) + 1
    const row = (s, i, module_id = null) => ({ track_id: track.id, module_id, title: s.title, description: s.description || null, estimated_minutes: s.estimated_minutes || null, sort_order: from + i })
    const rows = planned.map((s, i) => row(s, i))
    if (parts.length) {
      const made = await write(table('modules').insert(parts.map((m, i) => ({ track_id: track.id, title: m.title, description: m.description || null, sort_order: data.modules.length + i }))).select())
      for (const [i, m] of parts.entries()) for (const l of m.lessons) rows.push(row(l, rows.length, made.find(x => x.sort_order === data.modules.length + i).id))
    }
    if (rows.length) await write(table('steps').insert(rows))
    if (resources.length) await write(table('resources').insert(resources.map(r => ({ track_id: track.id, title: r.title, type: RESOURCE_TYPES.find(t => (r.type || '').toLowerCase().startsWith(t.toLowerCase())) || 'Other', url: webLink(r.url), platform: r.platform || null, notes: r.why || null }))))
    await load()
  }

  const first = steps.find(s => s.id === open) || steps.find(s => s.id === usual)
  const cur = tab === undefined ? (first ? sectionOf(first) : null) : modules.some(m => m.id === tab) ? tab : null
  const part = modules.find(m => m.id === cur)
  const near = steps.filter(s => sectionOf(s) === cur)
  const shown = open === LOOSE && !cur ? LOOSE : near.find(s => s.id === open) || near.find(s => s.id === usual) || near[0] || (cur ? null : LOOSE)
  const pickTab = id => { setTab(id); setOpen(null); if (view === 'board') onView('steps') }
  const done = doneOf(near)
  const plain = t => (t || '').replace(/^•\s*/gm, '').replace(/\s+/g, ' ').trim()

  const entry = s => (
    <li key={s.id} className={`${shown === s ? 'here' : ''} ${s.status === 'Done' ? 'done' : ''}`}>
      <button className="learn-tick" aria-pressed={s.status === 'Done'} aria-label={`Mark ${s.title} as ${s.status === 'Done' ? 'not done' : 'done'}`} onClick={() => update(s.id, { status: s.status === 'Done' ? 'In progress' : 'Done' }).catch(() => {})}>{s.status === 'Done' && <Check size={13} strokeWidth={3} />}</button>
      <button className="learn-name" aria-current={shown === s || undefined} onClick={() => setOpen(s.id)}><b>{s.title}{s.is_weekly_focus && <Star size={12} fill="currentColor" aria-label="This week" />}</b><small>{plain(s.notes) || plain(s.reflection_notes) || plain(s.description) || 'Nothing written yet'}</small><small>{format(parseISO(s.created_at), 'd MMM yyyy')}</small></button>
    </li>
  )

  return (
    <div className="learn">
      <div className="note-where">
        <button className="learn-back" onClick={onBack}><ArrowLeft size={15} /> Learning</button>
        {topics.length > 1 && <select aria-label="Go to another topic" value={track.id} onChange={e => onSwitch(e.target.value)}>{topics.map(t => <option key={t.id} value={t.id}>{t.name.trim()}</option>)}</select>}
      </div>
      {editing ? <TrackForm track={track} goals={goals} userId={userId} cover={cover} onCover={onCover} onSave={saveTrack} onCancel={() => setEditing(false)} onDelete={onDelete} /> : (
        <header className="learn-head">
          <TopicFolder id={track.id} cover={cover} />
          <div><h1>{track.name.trim()}</h1>
            {track.why_text && <p>{track.why_text}</p>}
            <small>{[stateOf(track, steps), track.category, track.target_date && `finish by ${format(parseISO(track.target_date), 'd MMM yyyy')}`].filter(Boolean).join(', ')}{track.private && <><Lock size={12} /> hidden from partners</>}</small></div>
          <button className="btn btn-ghost" onClick={() => setEditing(true)}>Edit</button>
        </header>
      )}
      {problem && <p className="look-problem" role="alert">{problem}</p>}
      <div className={`note-book ${topics.length > 1 ? 'many' : ''}`}>
      {topics.length > 1 && <nav className="note-topics" aria-label="Topics"><h3>Topics</h3>{topics.map(t => <button key={t.id} aria-current={t.id === track.id || undefined} onClick={() => t.id !== track.id && onSwitch(t.id)}><TopicFolder id={t.id} cover={t.cover} /><span>{t.name.trim()}</span></button>)}</nav>}
      <div className="note-main">
      <SectionTabs track={track} userId={userId} modules={modules} setModules={fn => setData(d => ({ ...d, modules: fn(d.modules) }))} current={cur} onBoard={view === 'board'} onPick={pickTab} onOpenBoard={() => onView('board')} onProblem={setProblem} />
      {view === 'board' ? <Board userId={userId} id={track.id} onStep={data && ((title, notes) => addStep(title, null, notes || null))} /> : !data ? !problem && <p>Loading…</p> : (
        <div className={`learn-book ${open ? 'reading' : ''}`}>
          <nav className="learn-list" aria-label="Entries in this section">
            <button className="btn btn-learn note-new" disabled={busy} onClick={newEntry}><SquarePen size={16} /> New entry</button>
            {part?.description && <p>{part.description}</p>}
            <ul>{near.map(entry)}
              {!cur && <li className={`loose ${shown === LOOSE ? 'here' : ''}`}><button className="learn-name" aria-current={shown === LOOSE || undefined} onClick={() => setOpen(LOOSE)}><b>Loose thoughts</b><small>{plain(track.notes_text) || 'For anything without a home'}</small></button></li>}</ul>
            <div className="learn-list-foot">{near.length > 0 && <span>{done} of {near.length} done</span>}{aiEnabled && <button className="learn-quiet" onClick={() => setPlanning(true)}><Sparkles size={14} /> Plan this for me</button>}</div>
          </nav>
          {!shown ? <article className="card learn-page note-empty"><h2 className="learn-page-title">{part.title}</h2><p>Nothing in this section yet.</p><button className="btn btn-learn" disabled={busy} onClick={newEntry}><SquarePen size={16} /> Start the first entry</button></article> :
            shown === LOOSE
            ? <article className="card learn-page"><button className="learn-back learn-only-small" onClick={() => setOpen(null)}><ArrowLeft size={15} /> All entries</button><h2 className="learn-page-title">Loose thoughts</h2><Writing key={LOOSE} quiet label="Loose thoughts" rows={14} value={track.notes_text} placeholder={steps.length ? "Anything that doesn't belong to one entry" : 'Start writing, or make your first entry'} onSave={saveLoose} /></article>
            : <NotePage key={shown.id} step={shown} fresh={fresh === shown.id} files={files.filter(f => f.step_id === shown.id)} modules={modules} first={near[0] === shown} last={near.at(-1) === shown} aiEnabled={aiEnabled} userId={userId}
              onBack={() => setOpen(null)} onUpdate={(id, patch) => { if ('module_id' in patch) { setTab(patch.module_id); setOpen(id) } return update(id, patch) }} onDelete={async id => { await remove(id); setOpen(null) }} onMove={move} onFiles={setFiles} />}
          <div className="learn-rail">
            <Reading track={track} items={data.resources} onChange={fn => setData(d => ({ ...d, resources: fn(d.resources) }))} />
            <BoardPeek userId={userId} id={track.id} onOpen={() => onView('board')} />
          </div>
        </div>
      )}
      </div>
      </div>
      {planning && <PlanPanel track={track} resources={data.resources} userId={userId} onAdd={addPlan} onClose={() => setPlanning(false)} />}
    </div>
  )
}
