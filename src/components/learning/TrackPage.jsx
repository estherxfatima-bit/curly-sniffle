import { useEffect, useRef, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { ArrowLeft, Check, Lock, Plus, Sparkles, Star } from 'lucide-react'
import { RESOURCE_TYPES, doneOf, inOrder, stateOf, table, webLink, write } from '../../lib/learning'
import { useSteps } from '../../hooks/useSteps'
import Board from './Board'
import BoardPeek from './BoardPeek'
import NotePage from './NotePage'
import PlanPanel from './PlanPanel'
import Reading from './Reading'
import TopicFolder from './TopicFolder'
import TrackForm from './TrackForm'
import Writing from './Writing'

const LOOSE = 'loose'

export default function TrackPage({ track, goals, aiEnabled, userId, openStep, view, onView, cover, onCover, onBack, onChange, onDelete }) {
  const [data, setData] = useState(null)
  const [files, setFiles] = useState([])
  const [open, setOpen] = useState(openStep || null) // what you picked; otherwise a sensible one shows
  const [usual, setUsual] = useState(null)
  const [editing, setEditing] = useState(false)
  const [planning, setPlanning] = useState(false)
  const [problem, setProblem] = useState('')
  const [adding, setAdding] = useState({ text: '', to: null, busy: false })
  const [section, setSection] = useState(null)
  const line = useRef(null)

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
      setProblem(''); setSteps(l => [...l, step]); setOpen(step.id)
    } catch (e) { setProblem(e.message); throw e }
  }
  async function submit(e) {
    e.preventDefault()
    const title = adding.text.trim()
    if (!title || adding.busy) return
    setAdding(a => ({ ...a, busy: true }))
    try { await addStep(title, adding.to); setAdding({ text: '', to: null, busy: false }) } catch { setAdding(a => ({ ...a, busy: false })) }
  }
  async function addSection(e) {
    e.preventDefault()
    if (!section.trim()) return
    try {
      const m = await write(table('modules').insert({ track_id: track.id, title: section.trim(), sort_order: modules.length }).select().single())
      setData(d => ({ ...d, modules: [...d.modules, m] })); setSection(null); setProblem('')
    } catch (err) { setProblem(err.message) }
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

  const shown = open === LOOSE || !steps.length ? LOOSE : steps.find(s => s.id === open) || steps.find(s => s.id === usual) || steps[0]
  const near = shown !== LOOSE && steps.filter(s => sectionOf(s) === sectionOf(shown))
  const done = doneOf(steps)
  const plain = t => (t || '').replace(/^•\s*/gm, '').replace(/\s+/g, ' ').trim()

  const entry = s => (
    <li key={s.id} className={`${shown === s ? 'here' : ''} ${s.status === 'Done' ? 'done' : ''}`}>
      <button className="learn-tick" aria-pressed={s.status === 'Done'} aria-label={`Mark ${s.title} as ${s.status === 'Done' ? 'not done' : 'done'}`} onClick={() => update(s.id, { status: s.status === 'Done' ? 'In progress' : 'Done' }).catch(() => {})}>{s.status === 'Done' && <Check size={13} strokeWidth={3} />}</button>
      <button className="learn-name" aria-current={shown === s || undefined} onClick={() => setOpen(s.id)}><b>{s.title}{s.is_weekly_focus && <Star size={12} fill="currentColor" aria-label="This week" />}</b><small>{plain(s.notes) || plain(s.reflection_notes) || plain(s.description) || 'No notes yet'}</small></button>
    </li>
  )

  return (
    <div className="learn">
      <button className="learn-back" onClick={onBack}><ArrowLeft size={15} /> Learning</button>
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
      <div className="learn-tabs" role="tablist">{[['steps', 'Notes'], ['board', 'Board']].map(([id, name]) => <button key={id} role="tab" aria-selected={view === id} onClick={() => onView(id)}>{name}</button>)}</div>
      {view === 'board' ? <Board userId={userId} id={track.id} onStep={data && ((title, notes) => addStep(title, null, notes || null))} /> : !data ? !problem && <p>Loading…</p> : (
        <div className={`learn-book ${open ? 'reading' : ''}`}>
          <nav className="learn-list" aria-label="Notes in this folder">
            <form className="learn-add" onSubmit={submit}>
              <input ref={line} aria-label="New note or step" value={adding.text} onChange={e => setAdding({ ...adding, text: e.target.value })} placeholder={adding.to ? `New in ${modules.find(m => m.id === adding.to)?.title}` : 'New note or step'} />
              <button className="btn btn-learn" disabled={!adding.text.trim() || adding.busy} aria-label="Add"><Plus size={17} /></button>
            </form>
            {steps.length > 0 && <div className="learn-progress"><span>{done} of {steps.length} done</span><div className="learn-bar"><i style={{ width: `${done / steps.length * 100}%` }} /></div></div>}
            <ul>{steps.filter(s => !sectionOf(s)).map(entry)}</ul>
            {modules.map(m => {
              const mine = steps.filter(s => s.module_id === m.id)
              return <section key={m.id}><h3>{m.title}<button aria-label={`Add to ${m.title}`} title={`Add to ${m.title}`} onClick={() => { setAdding(a => ({ ...a, to: m.id })); line.current.focus() }}><Plus size={15} /></button></h3>{m.description && <p>{m.description}</p>}<ul>{mine.map(entry)}</ul></section>
            })}
            <ul><li className={`loose ${shown === LOOSE ? 'here' : ''}`}><button className="learn-name" aria-current={shown === LOOSE || undefined} onClick={() => setOpen(LOOSE)}><b>Loose thoughts</b><small>{plain(track.notes_text) || 'For anything without a home'}</small></button></li></ul>
            {section === null
              ? <div className="learn-list-foot"><button className="learn-quiet" onClick={() => setSection('')}>Add a section</button>{aiEnabled && <button className="learn-quiet" onClick={() => setPlanning(true)}><Sparkles size={14} /> Plan this for me</button>}</div>
              : <form className="learn-add" onSubmit={addSection}><input autoFocus aria-label="Section name" value={section} onChange={e => setSection(e.target.value)} onKeyDown={e => e.key === 'Escape' && setSection(null)} onBlur={() => !section.trim() && setSection(null)} placeholder="Section name" /><button className="btn btn-learn" disabled={!section.trim()}>Add</button></form>}
          </nav>
          {shown === LOOSE
            ? <article className="card learn-page"><button className="learn-back learn-only-small" onClick={() => setOpen(null)}><ArrowLeft size={15} /> All notes</button><h2 className="learn-page-title">Loose thoughts</h2><Writing key={LOOSE} quiet label="Loose thoughts" rows={14} value={track.notes_text} placeholder={steps.length ? "Anything that doesn't belong to one note" : 'Start writing, or add your first note on the left'} onSave={saveLoose} /></article>
            : <NotePage key={shown.id} step={shown} files={files.filter(f => f.step_id === shown.id)} modules={modules} first={near[0] === shown} last={near.at(-1) === shown} aiEnabled={aiEnabled} userId={userId}
              onBack={() => setOpen(null)} onUpdate={update} onDelete={async id => { await remove(id); setOpen(null) }} onMove={move} onFiles={setFiles} />}
          <div className="learn-rail">
            <Reading track={track} items={data.resources} onChange={fn => setData(d => ({ ...d, resources: fn(d.resources) }))} />
            <BoardPeek userId={userId} id={track.id} onOpen={() => onView('board')} />
          </div>
        </div>
      )}
      {planning && <PlanPanel track={track} resources={data.resources} userId={userId} onAdd={addPlan} onClose={() => setPlanning(false)} />}
    </div>
  )
}
