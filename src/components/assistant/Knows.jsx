import { useState } from 'react'
import { format, parseISO } from 'date-fns'
import { TOPICS, addNote, changeNote, keepNote, lastMonth, monthSays, needsCheck, readMonth, removeNote, shortenOld, turnDown, unread } from '../../lib/assistant'
import { iso } from '../../lib/partners'
import { useSave } from '../../hooks/useSave'

const when = d => format(parseISO(d), 'MMM yyyy')

function Edit({ start, say, onSave, onClose }) {
  const [text, setText] = useState(start), { busy, note, run } = useSave()
  return (
    <form className="as-edit" onSubmit={e => { e.preventDefault(); if (text.trim()) run(async () => { await onSave(text.trim()); onClose() }) }}>
      <textarea aria-label="Note" autoFocus rows={2} maxLength={900} value={text} onChange={e => setText(e.target.value)} />
      <div><button className="btn btn-career" disabled={busy || !text.trim()}>{say}</button><button type="button" className="wk-link" onClick={onClose}>Cancel</button></div>{note}
    </form>
  )
}

// Something to say yes or no to.
function Check({ title, why, yes, onYes, onChange, no, onNo, start }) {
  const [editing, setEditing] = useState(false), { busy, note, run } = useSave()
  if (editing) return <li><Edit start={start} say="Keep this" onSave={onChange} onClose={() => setEditing(false)} /></li>
  return <li><p>{title}</p>{why && <small>{why}</small>}<div><button type="button" className="btn btn-career" disabled={busy} onClick={() => run(onYes)}>{yes}</button><button type="button" className="wk-link" disabled={busy} onClick={() => setEditing(true)}>Change it</button><button type="button" className="wk-link" disabled={busy} onClick={() => run(onNo)}>{no}</button></div>{note}</li>
}

function Note({ n, refresh }) {
  const [open, setOpen] = useState(''), { busy, note, run } = useSave()
  if (open === 'edit') return <li><Edit start={n.body} say="Save" onSave={async body => { await changeNote(n.id, { body, checked_on: iso(new Date()) }); await refresh() }} onClose={() => setOpen('')} /></li>
  return (
    <li><button type="button" className="as-note" aria-expanded={!!open} onClick={() => setOpen(open ? '' : 'more')}><span>{n.topic === 'month' ? <b>{format(parseISO(`${n.month}-01`), 'MMMM yyyy')}</b> : null}{n.body}</span>{n.topic !== 'month' && <small>{when(n.checked_on)}</small>}</button>
      {open && <div className="as-do">{n.why && <small>{n.why}</small>}<button type="button" className="wk-link" onClick={() => setOpen('edit')}>Change</button><button type="button" className="wk-link" disabled={busy} onClick={() => run(async () => { await removeNote(n.id); await refresh() })}>Remove</button></div>}{note}</li>
  )
}

export default function Knows({ userId, held, refresh }) {
  const { list, on, old } = held, [adding, setAdding] = useState(''), [said, setSaid] = useState(''), [reading, setReading] = useState(''), { busy, note, run } = useSave()
  const asked = list.filter(n => n.status === 'asked'), kept = list.filter(n => n.status === 'kept'), stale = needsCheck(list), months = on ? unread(list) : [], next = months.find(k => k === lastMonth()), earlier = months.filter(k => k !== next)
  const groups = [...new Set(asked.map(n => n.month || ''))].sort().reverse(), fromOld = list.some(n => n.why === 'From what you wrote in Settings')
  const then = work => async () => { await work(); await refresh() }
  const read = key => run(async () => { setReading(key); setSaid(''); try { const got = await readMonth(userId, key); setSaid(got.quiet ? `There isn’t enough logged in ${got.name} to learn from.` : `Read ${got.name}. Check what it found.`); await refresh() } finally { setReading('') } })
  const past = say => earlier.length > 0 && <p className="as-earlier">{say} {earlier.map(k => <button key={k} type="button" className="wk-link" disabled={busy} onClick={() => read(k)}>{monthSays(k)}</button>)}</p>
  return (
    <div className="as-knows">
      {note}{said && <p className="as-said" role="status">{said}</p>}
      {next && <section className="as-card">
        <h3>{reading ? `Reading ${monthSays(reading)}…` : `Learn from ${monthSays(next)}`}</h3>
        <p>{reading ? 'This can take up to a minute.' : 'It reads your to-dos, notes, weekly tasks, reflections and business work for the month, then suggests what’s worth remembering. It costs a few pence of Claude credit.'}</p>
        <button type="button" className="btn btn-career" disabled={busy} onClick={() => read(next)}>Read {monthSays(next)}</button>
        {past('Or an earlier month:')}
      </section>}

      {groups.map(g => { const these = asked.filter(n => (n.month || '') === g); return (
        <section key={g} className="as-card"><h3>{g ? `${monthSays(g)}: ` : 'From Settings: '}{these.length} to check</h3>
          <ul className="as-check">{these.map(n => <Check key={n.id} title={n.body} start={n.body} why={[n.why, n.replaces && list.some(x => x.id === n.replaces) && `Instead of “${list.find(x => x.id === n.replaces).body}”`].filter(Boolean).join('. ')} yes="Yes, keep it" no="No" onYes={then(() => keepNote(n))} onChange={body => keepNote(n, body).then(refresh)} onNo={then(() => turnDown(n))} />)}</ul>
          {these.length > 2 && <button type="button" className="wk-link" disabled={busy} onClick={() => run(then(async () => { for (const n of these) await keepNote(n) }))}>Keep all {these.length}</button>}</section>) })}

      {stale.length > 0 && <section className="as-card"><h3>Still true?</h3><ul className="as-check">{stale.slice(0, 5).map(n => <Check key={n.id} title={n.body} start={n.body} why={`You last checked this in ${when(n.checked_on)}`} yes="Still true" no="Remove it" onYes={then(() => changeNote(n.id, { checked_on: iso(new Date()) }))} onChange={body => changeNote(n.id, { body, checked_on: iso(new Date()) }).then(refresh)} onNo={then(() => removeNote(n.id))} />)}</ul></section>}

      {old.trim().length > 200 && !fromOld && <section className="as-card"><h3>{kept.length ? 'Bring in what you wrote before' : 'Start with what you wrote before'}</h3><p>There’s a long piece about you in Settings{kept.length ? '. It isn’t used in answers now that there are notes here' : ', and some of it may be out of date'}. It can be turned into short notes for you to check.</p><button type="button" className="btn btn-career" disabled={busy} onClick={() => run(then(() => shortenOld(userId, old, list)))}>{busy && !reading ? 'Reading it…' : 'Make short notes'}</button></section>}

      <section className="as-list"><h3>What it knows about you</h3><p className="wk-quiet">Only you can see this. It only keeps what you’ve said yes to.</p>
        {TOPICS.map(([id, name]) => <div key={id}><h4>{name}</h4><ul>{kept.filter(n => n.topic === id).map(n => <Note key={n.id} n={n} refresh={refresh} />)}</ul>
          {adding === id ? <Edit start="" say="Add" onSave={async body => { await addNote(userId, { topic: id, body, why: 'You added this' }); await refresh() }} onClose={() => setAdding('')} /> : <button type="button" className="wk-link" onClick={() => setAdding(id)}>Add</button>}</div>)}
        {kept.some(n => n.topic === 'month') && <div><h4>Past months</h4><ul>{kept.filter(n => n.topic === 'month').sort((a, b) => b.month.localeCompare(a.month)).map(n => <Note key={n.id} n={n} refresh={refresh} />)}</ul></div>}
      </section>
      {!next && past(reading ? `Reading ${monthSays(reading)}…` : 'Learn from an earlier month:')}
    </div>
  )
}
