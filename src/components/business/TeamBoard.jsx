import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { byUrgency, dueState, involves } from '../../lib/business'
import { hasRoles, kindsFor, rolesOf } from '../../lib/businessRoles'
import { likelyFor } from '../../lib/businessLoad'
import DueLabel from './DueLabel'
import Face from './Face'

const SHOWN = 4, UNTAKEN = 3

// Who has what in one business: a column each, and one for what nobody has.
// On a phone the columns become buttons you switch between.
export default function TeamBoard({ area, members, tasks, userId, allTasks, onEdit, onToggle, onGive, onSaveRoles }) {
  const [shown, setShown] = useState(userId)
  const [editing, setEditing] = useState(null) // whose card
  const open = [...tasks].sort(byUrgency), nobody = open.filter(t => !t.owner_id && !t.collaborator_ids?.length)
  const columns = [...members].sort((a, b) => (b.user_id === userId) - (a.user_id === userId)).map(m => ({ ...m, theirs: open.filter(t => involves(t, m.user_id)) }))
  const nameOf = id => members.find(m => m.user_id === id)?.display_name

  const row = (t, action) => (
    <li key={t.id}>
      <button className="toggle-dot" onClick={() => onToggle(t)} aria-label={`Mark ${t.title} as done`} />
      <div>
        <button className="business-team-title" onClick={() => onEdit(t)}>{t.title}</button>
        <small><DueLabel item={t} plain />{t.asked_by && <span>{t.due_date && ', '}{t.owner_id === userId ? 'waiting for your answer' : `${nameOf(t.owner_id)} hasn't answered yet`}</span>}</small>
        {action}
      </div>
    </li>
  )
  const more = (list, max, to) => list.length > max && <Link className="business-more" to={allTasks(to)}>{list.length - max} more <ChevronRight size={13} /></Link>

  return (
    <section aria-label="Who has what">
      <div className="business-team-switch" role="group" aria-label="Whose tasks">
        {[...columns.map(m => [m.user_id, m.display_name, m.theirs]), ['nobody', 'Nobody', nobody]].map(([id, name, list]) => <button key={id} aria-pressed={shown === id} onClick={() => setShown(id)}>{name} {list.length}</button>)}
      </div>
      <div className="business-team">
        {columns.map(m => {
          const late = m.theirs.filter(t => dueState(t) === 'overdue').length, does = rolesOf(area).filter(r => r.owner_id === m.user_id).map(r => r.name).join(', ')
          return (
            <article key={m.user_id} className={`card ${shown === m.user_id ? 'shown' : ''}`} aria-label={m.display_name}>
              <header><h3><Face person={m} size={28} />{m.display_name}</h3><p>{m.theirs.length} open{late > 0 && <b>, {late} overdue</b>}</p></header>
              {editing === m.user_id
                ? <Does area={area} person={m} me={m.user_id === userId} tasks={tasks} onSave={async roles => { await onSaveRoles(area, roles); setEditing(null) }} onClose={() => setEditing(null)} />
                : hasRoles(area) && <p className="business-team-does">{does} <button className="business-more" aria-label={`Change what ${m.display_name} does in ${area.name}`} onClick={() => setEditing(m.user_id)}>{does ? 'Change' : `Add what ${m.user_id === userId ? 'you do' : `${m.display_name} does`} here`}</button></p>}
              {m.theirs.length ? <ul>{m.theirs.slice(0, SHOWN).map(t => row(t, m.user_id !== userId && t.owner_id === m.user_id && <button className="business-more" aria-label={`Take ${t.title}`} onClick={() => onGive(t, userId)}>I'll take this</button>))}</ul> : <p className="business-team-none">Nothing in {area.name} at the moment.</p>}
              {more(m.theirs, SHOWN, m.user_id === userId ? 'mine' : m.user_id)}
            </article>
          )
        })}
        <article className={`card untaken ${shown === 'nobody' ? 'shown' : ''}`} aria-label="Nobody yet">
          <header><h3><Face size={28} />Nobody yet</h3><p>{nobody.length} open</p></header>
          <p className="business-team-does">{nobody.length === 0 ? 'Every task here has someone on it.' : `Tap a name to give it to them.${nobody.slice(0, UNTAKEN).some(t => likelyFor(area, t)) ? ' The likely one is highlighted.' : ''}`}</p>
          <ul>{nobody.slice(0, UNTAKEN).map(t => {
            const likely = likelyFor(area, t)
            return row(t, <div className="business-team-give">{columns.map(m => <button key={m.user_id} className={likely === m.user_id ? 'likely' : ''} aria-label={`Give ${t.title} to ${m.display_name}`} onClick={() => onGive(t, m.user_id)}>{m.display_name}</button>)}</div>)
          })}</ul>
          {more(nobody, UNTAKEN, 'unowned')}
        </article>
      </div>
    </section>
  )
}

// One person per kind of work, so picking it here takes it off the other card.
function Does({ area, person, me, tasks, onSave, onClose }) {
  const [draft, setDraft] = useState(() => rolesOf(area))
  const [custom, setCustom] = useState('')
  const [kinds] = useState(() => kindsFor(area, tasks))
  const names = [...new Set([...kinds, ...draft.map(r => r.name)])]
  const has = name => draft.some(r => r.name === name && r.owner_id === person.user_id)
  const toggle = name => setDraft(d => [...d.filter(r => r.name !== name), ...(has(name) ? [] : [{ name, owner_id: person.user_id }])])
  function add(e) {
    e.preventDefault()
    const typed = custom.trim(), name = names.find(x => x.toLowerCase() === typed.toLowerCase()) || typed
    if (name && !has(name)) toggle(name)
    setCustom('')
  }
  return (
    <div className="business-kinds">
      <p>What {me ? 'do you' : `does ${person.display_name}`} do in {area.name}?</p>
      {names.map(k => <button key={k} className="business-chip" aria-pressed={has(k)} onClick={() => toggle(k)}>{k}</button>)}
      <form onSubmit={add}><input value={custom} maxLength={40} onChange={e => setCustom(e.target.value)} placeholder="Something else" aria-label="Another kind of work" /><button className="btn btn-sm btn-ghost" disabled={!custom.trim()}>Add</button></form>
      <button className="btn btn-sm btn-business" onClick={() => onSave(draft)}>Done</button><button className="btn btn-sm btn-ghost" onClick={onClose}>Cancel</button>
    </div>
  )
}
