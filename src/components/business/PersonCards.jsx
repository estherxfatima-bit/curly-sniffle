import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Plus } from 'lucide-react'
import { byUrgency, dueState, involves } from '../../lib/business'
import { KINDS, guessRole, hasRoles, roleOn, rolesOf } from '../../lib/businessRoles'
import DueLabel from './DueLabel'

const SHOWN = 3

// A card for each person: what they do, and what's on their plate. New tasks
// go to whoever does that kind of work.
export default function PersonCards({ space, tasks, userId, allTasks, onEdit, onSaveRoles, onSort }) {
  const [editing, setEditing] = useState(null) // whose card
  const [draft, setDraft] = useState([]) // saved when they press Done
  const [custom, setCustom] = useState('')
  const [sorting, setSorting] = useState(false)
  const [skipped, setSkipped] = useState([])
  const roles = editing ? draft : rolesOf(space), nameOf = id => space.members.find(m => m.user_id === id)?.display_name
  const canSet = hasRoles(space) && space.members.find(m => m.user_id === userId)?.role === 'owner'
  const kinds = [...new Set([...Object.keys(KINDS), ...roles.map(r => r.name)])]

  // One person per kind of work, so picking it on one card takes it off the other.
  const toggle = (name, person) => setDraft(d => (d.some(r => r.name === name && r.owner_id === person) ? d.filter(r => r.name !== name) : [...d.filter(r => r.name !== name), { name, owner_id: person }]))
  const edit = person => { setDraft(rolesOf(space)); setEditing(person) }
  const finish = async () => { await onSaveRoles(space, draft); setEditing(null) }
  const nobody = tasks.filter(t => !t.owner_id)
  const found = nobody.map(task => ({ task, role: roleOn(roles, task.labels) || guessRole(roles, task.title) })).filter(x => x.role && nameOf(x.role.owner_id))
  const chosen = found.filter(x => !skipped.includes(x.task.id))

  return (
    <section aria-label="Who does what">
      <div className="business-people-cards">
        {space.members.map(m => {
          const theirs = tasks.filter(t => involves(t, m.user_id)).sort(byUrgency), late = theirs.filter(t => dueState(t) === 'overdue').length
          const mine = roles.filter(r => r.owner_id === m.user_id)
          return (
            <article key={m.user_id} className="card" aria-label={m.display_name}>
              <header><h3>{m.display_name}</h3><p>{theirs.length} open{late > 0 && <b>, {late} overdue</b>}</p></header>
              {editing === m.user_id ? (
                <div className="business-kinds">
                  <p>What does {m.user_id === userId ? 'this include for you' : `${m.display_name} do`}?</p>
                  {kinds.map(k => <button key={k} className="business-chip" aria-pressed={mine.some(r => r.name === k)} onClick={() => toggle(k, m.user_id)}>{k}</button>)}
                  <form onSubmit={e => { e.preventDefault(); const k = custom.trim(), same = kinds.find(x => x.toLowerCase() === k.toLowerCase()) || k; if (k && !mine.some(r => r.name === same)) toggle(same, m.user_id); setCustom('') }}>
                    <input value={custom} maxLength={40} onChange={e => setCustom(e.target.value)} placeholder="Something else" aria-label="Another kind of work" /><button className="btn btn-sm btn-ghost" disabled={!custom.trim()}>Add</button>
                    <button type="button" className="btn btn-sm btn-business" onClick={finish}>Done</button>
                  </form>
                </div>
              ) : hasRoles(space) && (
                <div className="business-kinds">
                  {mine.map(r => <span key={r.name}>{r.name}</span>)}
                  {canSet && <button className="business-more" onClick={() => edit(m.user_id)}>{mine.length ? 'Change' : <><Plus size={13} /> Add what {m.user_id === userId ? 'you do' : 'they do'}</>}</button>}
                </div>
              )}
              {theirs.slice(0, SHOWN).map(t => <button key={t.id} className="business-row" onClick={() => onEdit(t)}><span>{t.title}</span><small><DueLabel item={t} plain /></small></button>)}
              {theirs.length === 0 && <p style={{ fontSize: 14 }}>Nothing on their plate.</p>}
              {theirs.length > SHOWN && <Link className="business-more" to={allTasks(m.user_id)}>{theirs.length - SHOWN} more <ChevronRight size={13} /></Link>}
            </article>
          )
        })}
      </div>
      {nobody.length > 0 && !sorting && !editing && (
        <p className="business-nobody"><span>{nobody.length} {nobody.length === 1 ? 'task has' : 'tasks have'} nobody yet.{found.length > 0 && ` ${found.length} of them ${found.length === 1 ? 'fits' : 'fit'} what one of you does.`}</span>
          {found.length > 0 ? <button className="btn btn-sm btn-business" onClick={() => setSorting(true)}>Share them out</button> : <Link className="business-more" to={allTasks(null)}>See them <ChevronRight size={13} /></Link>}</p>
      )}
      {sorting && (
        <div className="card business-share" role="group" aria-label="Share out tasks">
          <h3>Share these out</h3>
          <p>Untick any that are wrong. The other person gets theirs as a request.</p>
          {found.map(({ task, role }) => (
            <label key={task.id}><input type="checkbox" checked={!skipped.includes(task.id)} onChange={() => setSkipped(s => (s.includes(task.id) ? s.filter(x => x !== task.id) : [...s, task.id]))} />
              <span>{task.title}<small>{nameOf(role.owner_id)}, {role.name}</small></span></label>
          ))}
          <div className="flex gap-2" style={{ marginTop: 10 }}><button className="btn btn-sm btn-business" disabled={!chosen.length} onClick={async () => { await onSort(space, chosen); setSorting(false); setSkipped([]) }}>Share out {chosen.length}</button><button className="btn btn-sm btn-ghost" onClick={() => setSorting(false)}>Cancel</button></div>
        </div>
      )}
    </section>
  )
}
