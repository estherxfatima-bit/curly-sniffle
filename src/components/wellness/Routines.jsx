import { useState } from 'react'
import { AREAS, around, every, inOrder, iso } from '../../lib/wellness'
import { HabitPicture } from '../shared/Drawn'
import { Side } from '../money/bits'
import { num, useSave } from '../../hooks/useSave'
import { Chips } from '../food/bits'

// One routine: tap the name for its steps, tick it off, or say when you did it.
export function Routine({ r, s, busy, onDone, onOpen }) {
  const [when, setWhen] = useState(false), today = iso(new Date()), note = around(r)
  return (
    <div className={`we-routine ${s.state}`}>
      <button type="button" className="we-name" onClick={onOpen}>{r.emoji && <i aria-hidden="true"><HabitPicture emoji={r.emoji} size={26} /></i>}<span><b>{r.name}</b><small>{s.says}{s.state === 'ask' && r.last_done_date ? '. When did you last do it?' : ''}</small>{note && <small className="we-note">{note}</small>}</span></button>
      {when ? <input type="date" autoFocus aria-label={`When you did ${r.name}`} max={today} defaultValue="" onBlur={() => setWhen(false)} onChange={e => { const d = e.target.value; if (d && d <= today && d > '2000') { onDone(d); setWhen(false) } }} />
        : <span>{s.state !== 'later' && <button type="button" className={`btn ${s.state === 'ask' ? 'fd-more' : 'btn-career'}`} disabled={busy} onClick={() => (s.state === 'ask' && r.last_done_date ? setWhen(true) : onDone(today))}>{s.state === 'ask' && r.last_done_date ? 'Pick the day' : 'Done today'}</button>}{(s.state !== 'ask' || !r.last_done_date) && <button type="button" className="wk-link" disabled={busy} onClick={() => setWhen(true)}>{s.state === 'later' ? 'I’ve done it' : 'Another day'}</button>}</span>}
    </div>
  )
}

const EMOJIS = ['💇', '🧖', '🛀', '💆', '✨', '🪒', '💅', '🦷', '💉'], lines = t => t.split('\n').map(x => x.trim()).filter(Boolean)
function Edit({ r, onSave, onCancel }) {
  const [f, setF] = useState({ name: r?.name || '', emoji: r?.emoji || '', area: r?.area || '', frequency_value: r?.frequency_value || 1, frequency_unit: r?.frequency_unit || 'weeks', remind_days_before: r?.remind_days_before ?? 2, last_done_date: r?.last_done_date || '', minutes: r?.minutes || '', steps: (r?.steps || []).join('\n'), products: (r?.products || []).join('\n'), before_days: r?.before_days || '', before_note: r?.before_note || '', after_days: r?.after_days || '', after_note: r?.after_note || '' })
  const { busy, note, run } = useSave(), set = patch => setF(x => ({ ...x, ...patch })), digits = (key, most = 3) => ({ inputMode: 'numeric', value: f[key], onChange: e => set({ [key]: e.target.value.replace(/\D/g, '').slice(0, most) }) })
  const save = e => { e.preventDefault(); run(() => onSave({ name: f.name.trim(), emoji: f.emoji || null, area: f.area || null, frequency_value: Math.max(1, num(f.frequency_value) || 1), frequency_unit: f.frequency_unit, remind_days_before: num(f.remind_days_before) || 0, last_done_date: f.last_done_date || null, minutes: num(f.minutes), steps: lines(f.steps), products: lines(f.products), before_days: num(f.before_days), before_note: f.before_note.trim() || null, after_days: num(f.after_days), after_note: f.after_note.trim() || null })) }
  return (
    <form className="fd-form" onSubmit={save}>
      <label>Name<input required autoFocus={!r} maxLength={80} placeholder="Wash day" value={f.name} onChange={e => set({ name: e.target.value })} /></label>
      <div><p>How often</p><div className="we-often"><span>Every</span><input aria-label="How many" {...digits('frequency_value')} /><select aria-label="Days, weeks or months" value={f.frequency_unit} onChange={e => set({ frequency_unit: e.target.value })}>{['days', 'weeks', 'months'].map(u => <option key={u}>{u}</option>)}</select></div></div>
      <div className="fd-nums"><label>Last did it<input type="date" max={iso(new Date())} value={f.last_done_date} onChange={e => set({ last_done_date: e.target.value })} /></label><label>Remind me<input aria-label="Days before to remind you" {...digits('remind_days_before', 2)} /><small>days before</small></label><label>Takes<input {...digits('minutes')} /><small>minutes</small></label></div>
      <div><p>Kind</p><Chips label="Kind" options={AREAS.map(a => [a, a])} on={f.area} pick={area => set({ area: f.area === area ? '' : area })} /></div>
      <div><p>Picture</p><div className="fd-chips we-emoji" role="group" aria-label="Picture">{EMOJIS.map(x => <button type="button" key={x} aria-label={x} aria-pressed={f.emoji === x} onClick={() => set({ emoji: f.emoji === x ? '' : x })}><HabitPicture emoji={x} size={24} /></button>)}</div></div>
      <label>Steps, one on each line<textarea rows={4} placeholder={'Pre-poo\nWash\nDeep condition\nStyle'} value={f.steps} onChange={e => set({ steps: e.target.value })} /></label>
      <label>Products<textarea rows={3} placeholder="One on each line" value={f.products} onChange={e => set({ products: e.target.value })} /></label>
      <div className="we-around"><p>Reminders around it, from your practitioner or the instructions</p><label><input aria-label="Days before" {...digits('before_days', 2)} /> days before<input aria-label="What to do before" maxLength={160} placeholder="What to stop or start" value={f.before_note} onChange={e => set({ before_note: e.target.value })} /></label><label><input aria-label="Days after" {...digits('after_days', 2)} /> days after<input aria-label="What to do after" maxLength={160} placeholder="What to avoid" value={f.after_note} onChange={e => set({ after_note: e.target.value })} /></label></div>
      {note}<footer><button className="btn btn-career" disabled={busy || !f.name.trim()}>Save</button><button type="button" className="wk-link" onClick={onCancel}>Cancel</button></footer>
    </form>
  )
}

export function RoutineCard({ r, well, onDone, onClose }) {
  const [editing, setEditing] = useState(!r), [sure, setSure] = useState(false), [ticked, setTicked] = useState([]), { busy, note, run } = useSave()
  if (editing) return <Side title={r ? 'Edit routine' : 'Add a routine'} onClose={onClose}><Edit r={r} onSave={async row => { await well.routine(row, r?.id); if (r) setEditing(false); else onClose() }} onCancel={() => (r ? setEditing(false) : onClose())} /></Side>
  const { s } = inOrder([r])[0], has = (r.steps || []).length
  return (
    <Side title={r.name} onClose={onClose}>
      <div className="fd-recipe we-card">
        <p className="wk-quiet">{[r.area, every(r), r.minutes && `about ${r.minutes} minutes`].filter(Boolean).join(' · ')}</p>
        <section className="fd-row"><p><span>{s.says}</span></p><Routine r={{ ...r, name: 'When', emoji: null }} s={{ ...s, says: '' }} busy={busy} onDone={d => run(async () => { await onDone(r, d); onClose() })} onOpen={() => {}} /></section>
        <label className="bc-pick">Plan the next one for<input type="date" min={iso(new Date())} disabled={busy} value={r.planned_for || ''} onChange={e => { const d = e.target.value; if (!d || d >= iso(new Date())) run(() => well.routine({ planned_for: d || null }, r.id)) }} />{r.planned_for && <button type="button" className="wk-link" disabled={busy} onClick={() => run(() => well.routine({ planned_for: null }, r.id))}>Clear</button>}</label>
        {note}
        {has > 0 && <><h3>Steps</h3><div className="fd-extras">{r.steps.map((x, i) => <label className="mo-check" key={i}><input type="checkbox" checked={ticked.includes(i)} onChange={() => setTicked(t => (t.includes(i) ? t.filter(y => y !== i) : [...t, i]))} />{x}</label>)}</div></>}
        {(r.products || []).length > 0 && <><h3>Products</h3><ul>{r.products.map((x, i) => <li key={i}>{x}</li>)}</ul></>}
        {(r.before_note || r.after_note) && <><h3>Around it</h3><ul>{r.before_note && <li>{r.before_days ? `${r.before_days} days before: ` : 'Before: '}{r.before_note}</li>}{r.after_note && <li>{r.after_days ? `For ${r.after_days} days after: ` : 'After: '}{r.after_note}</li>}</ul></>}
        <footer><button type="button" className="btn fd-more" onClick={() => setEditing(true)}>{has ? 'Edit' : 'Edit, or add steps'}</button>{sure ? <button type="button" className="wk-link mo-danger" disabled={busy} onClick={() => run(async () => { await well.removeRoutine(r.id); onClose() })}>Yes, delete it for good</button> : <button type="button" className="wk-link" onClick={() => setSure(true)}>Delete</button>}</footer>
      </div>
    </Side>
  )
}

export default function Routines({ list, busy, onDone, onOpen, onAdd }) {
  const [area, setArea] = useState('all'), areas = AREAS.filter(a => list.some(r => r.area === a)), all = inOrder(list.filter(r => area === 'all' || r.area === area)), part = [['Now', all.filter(x => ['due', 'soon'].includes(x.s.state))], ['Need a date', all.filter(x => x.s.state === 'ask')], ['Later', all.filter(x => x.s.state === 'later')]]
  if (!list.length) return <div className="fd-none"><h2>Things you do every so often</h2><p>Wash day, brows, nails, the dentist. Each one comes round again from the last time you did it.</p><button type="button" className="btn btn-career" onClick={onAdd}>Add a routine</button></div>
  return <>{areas.length > 1 && <div className="fd-filter"><Chips label="Kind" options={[['all', 'All'], ...areas.map(a => [a, a])]} on={area} pick={setArea} /></div>}{part.filter(p => p[1].length).map(([name, rows]) => <section key={name} className="we-part"><h2>{name}</h2>{rows.map(({ r, s }) => <Routine key={r.id} r={r} s={s} busy={busy} onDone={d => onDone(r, d)} onOpen={() => onOpen(r)} />)}</section>)}</>
}
