import { useEffect, useRef, useState } from 'react'
import { CONTENT_FORMATS } from '../../lib/constants'
import { CHECKS, MAKING, PLACES, moved, stageOf, stages } from '../../lib/content'
import { useSave } from '../../hooks/useSave'
import { Chips } from '../food/bits'
import { Side } from '../money/bits'

// Saves when you leave the box, and again if you close the panel while still in it.
function Words({ label, value, save, rows, hint, focus, max = 2000 }) {
  const [v, setV] = useState(value || ''), box = useRef(null), last = useRef(null)
  const keep = () => { const now = v.trim(); if (now !== (value || '')) save(now || null) }
  useEffect(() => { last.current = keep })
  useEffect(() => () => last.current?.(), [])
  useEffect(() => { if (focus) { box.current.focus({ preventScroll: true }); box.current.scrollIntoView({ block: 'center' }) } }, [focus])
  const Box = rows ? 'textarea' : 'input'
  return <label>{label}<Box ref={box} rows={rows} maxLength={max} value={v} placeholder={hint} onChange={e => setV(e.target.value)} onBlur={keep} /></label>
}
const Pick = ({ label, value, save, options, none }) => <label>{label}<select value={value || ''} onChange={e => save(e.target.value || null)}><option value="">{none}</option>{[...new Set([...(value ? [value] : []), ...options])].map(o => <option key={o}>{o}</option>)}</select></label>
const Day = ({ label, value, save, focus }) => { const box = useRef(null); useEffect(() => { if (focus) { box.current.scrollIntoView({ block: 'center' }); box.current.focus({ preventScroll: true }) } }, [focus]); return <label>{label}<input ref={box} type="date" value={value || ''} onChange={e => { const d = e.target.value; if (!d || (d >= '2000' && d < '2100')) save(d || null) }} /></label> }

// One idea, with everything about it in one place.
export default function IdeaOpen({ i, at, person, topics, batches, series, today, act, onMoved, onFlesh, onLast, onNumbers, onDeleted, onClose }) {
  const { busy, note, run } = useSave(), [sure, setSure] = useState(false), s = stageOf(i, person), checks = i.editing_checklist || {}
  const set = key => value => run(() => act.change(i.id, { [key]: value })), go = to => to !== s && run(() => onMoved(i, moved(i, to, today), to))
  const [title, setTitle] = useState(i.title), rename = () => { const t = title.trim(); if (!t) setTitle(i.title); else if (t !== i.title) set('title')(t) }
  return (
    <Side title={i.title} onClose={onClose}>
      <div className="fd-recipe fd-form co-open">
        <Chips label="How far along" options={stages(person)} on={s} pick={go} />
        {s === 'make' && <div><p>Where it’s up to</p><Chips label="Where it’s up to" options={MAKING} on={MAKING.some(([k]) => k === i.production_stage) ? i.production_stage : 'Filming scheduled'} pick={set('production_stage')} /></div>}
        {note}
        {s === 'with' && <Words label={`Is ${person} waiting for anything from you?`} value={i.needs} save={set('needs')} hint="One picture, the voiceover" max={200} />}
        <Words label="Opening line" value={i.hook} save={set('hook')} rows={2} hint="The first thing they hear or read" focus={at === 'hook'} />
        <Words label="Caption" value={i.caption_notes} save={set('caption_notes')} rows={3} focus={at === 'caption'} />
        <div className="co-two">
          {s === 'posted' ? <><Day label="Posted on" value={i.posted_date} save={set('posted_date')} /><Pick label="Where" value={i.posted_where} save={set('posted_where')} options={PLACES} none="Pick one" /></> : <><Day label="Film it" value={i.film_on} save={set('film_on')} focus={at === 'film'} /><Day label="Post it" value={i.post_on} save={set('post_on')} /></>}
          <Pick label="Topic" value={i.pillar} save={set('pillar')} options={topics.map(t => t.name)} none="No topic" />
          <Pick label="Kind" value={i.format} save={set('format')} options={CONTENT_FORMATS} none="Pick one" />
        </div>
        <Words label="Notes" value={i.notes} save={set('notes')} rows={3} />
        <p className="co-acts"><button type="button" className="btn co-plain" onClick={() => onFlesh(i)}>Help me flesh it out</button>{i.last_flesh_out_id && <button type="button" className="wk-link" onClick={() => onLast(i)}>See the last one</button>}{s === 'posted' && <button type="button" className="wk-link" onClick={() => onNumbers(i)}>{i.views == null ? 'Add how it did' : 'Change how it did'}</button>}</p>
        {s === 'posted' && i.views != null && <p className="wk-quiet">{[[i.views, 'views'], [i.likes, 'likes'], [i.comments, 'comments'], [i.saves, 'saves'], [i.shares, 'shares']].filter(([n]) => n != null).map(([n, w]) => `${n.toLocaleString('en-GB')} ${w}`).join(', ')}</p>}
        <details open={['Filmed', 'Editing'].includes(i.production_stage)}><summary>Filming and editing</summary>
          <Words label="Filming notes" value={i.filming_notes} save={set('filming_notes')} rows={2} hint="Shots, sound, anything to fix" />
          <div className="co-checks">{CHECKS.map(([k, say]) => <label key={k}><input type="checkbox" checked={!!checks[k]} disabled={busy} onChange={e => set('editing_checklist')({ ...checks, [k]: e.target.checked })} />{say}</label>)}</div>
        </details>
        <details><summary>More</summary>
          <label>Name<input value={title} maxLength={200} onChange={e => setTitle(e.target.value)} onBlur={rename} onKeyDown={e => { if (e.key === 'Enter') e.target.blur() }} /></label>
          <div className="co-two">
            <Pick label="Filmed together with" value={i.batch} save={set('batch')} options={batches.map(b => b.name)} none="Nothing" />
            <Pick label="Series" value={i.series} save={set('series')} options={series} none="Not in one" />
          </div>
          <Words label="Sound" value={i.sound} save={set('sound')} max={200} />
          <Words label="Made from" value={i.repurpose_from} save={set('repurpose_from')} hint="An older post you’re reusing" max={200} />
          <Words label="Link" value={i.reference_url} save={set('reference_url')} hint="https://" />
        </details>
        {/^https?:\/\//.test(i.reference_url || '') && <a href={i.reference_url} target="_blank" rel="noreferrer">Open the link you saved</a>}
        <footer>{sure ? <button type="button" className="wk-link mo-danger" disabled={busy} onClick={() => run(async () => { await onDeleted(i); onClose() })}>Yes, delete it</button> : <button type="button" className="wk-link" onClick={() => setSure(true)}>Delete</button>}</footer>
      </div>
    </Side>
  )
}
