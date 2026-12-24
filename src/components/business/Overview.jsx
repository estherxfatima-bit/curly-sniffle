import { Link } from 'react-router-dom'
import { format, addDays, parseISO } from 'date-fns'
import { ChevronRight, Flag } from 'lucide-react'
import { areaStyle, byUrgency, dueState, involves, isDecision, isPressing, openBlockers } from '../../lib/business'
import TaskRow from './TaskRow'
import AreaCard from './AreaCard'
import ProjectProgress from './ProjectProgress'

const iso = d => format(d, 'yyyy-MM-dd')

// The short version: what needs someone now, then where each part stands.
export default function Overview({ data, members, pulled, userId, onToggle, onEdit, onPull, money }) {
  const { items, blockers, areas, projects, numbers, goals, sources } = data
  const open = items.filter(i => i.kind === 'task' && !i.done)
  const areaOf = t => areas.find(a => a.id === t.area_id)
  const waitingOn = t => openBlockers(t, blockers, items)
  const pressing = open.filter(t => isPressing(t)).sort(byUrgency)
  const late = open.filter(t => dueState(t) === 'overdue').length
  const stuck = open.filter(t => t.stage === 'waiting' || (waitingOn(t).length && isPressing(t))), decisions = open.filter(isDecision)
  const attention = [...new Map([...stuck, ...decisions].map(t => [t.id, t])).values()].sort(byUrgency)
  const today = iso(new Date()), in7 = iso(addDays(new Date(), 7))
  const week = open.filter(t => t.due_date && t.due_date >= today && t.due_date <= in7)
  const milestones = open.filter(t => t.is_milestone && t.due_date >= today).sort((a, b) => (a.due_date < b.due_date ? -1 : 1)).slice(0, 4)
  const active = projects.filter(p => p.status === 'active')
  const who = id => members.find(m => m.user_id === id)?.display_name || 'No owner yet'

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 24, marginBottom: 24 }}>
      <section className="card" aria-label="Needs attention">
        <div className="flex items-center gap-2 mb-2"><h2 style={{ fontSize: '1.35rem', flex: 1 }}>Needs attention</h2>
          {pressing.length > 0 && <Link to="/business/tasks?view=pressing" className="business-more">All {pressing.length} <ChevronRight size={13} /></Link>}</div>
        {pressing.length === 0 ? <p style={{ fontSize: 14 }}>Nothing overdue or due in the next 3 days.</p>
          : pressing.slice(0, 4).map(t => <TaskRow key={t.id} item={t} area={areaOf(t)} members={members} pulled={pulled} showArea brief waitingOn={waitingOn(t)} onToggle={onToggle} onEdit={onEdit} onPull={onPull} />)}
        {late > 0 && <p style={{ fontSize: 13, marginTop: 12 }}>{late} {late === 1 ? 'task is' : 'tasks are'} overdue. <Link to="/business/review" style={{ color: 'var(--business)', fontWeight: 600 }}>Go through them together</Link></p>}
      </section>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 20 }}>
        {areas.map(a => <AreaCard key={a.id} area={a} items={items.filter(i => i.area_id === a.id)} numbers={numbers.filter(n => n.area_id === a.id)} />)}
      </div>

      <div className="business-two">
        <section className="card" aria-label="Next 7 days">
          <h3 className="mb-2">Next 7 days</h3>
          {[...members.map(m => m.user_id), null].map(id => {
            const theirs = week.filter(t => (id ? involves(t, id) : !t.owner_id)).sort(byUrgency)
            if (!id && !theirs.length) return null
            return <div key={id || 'none'} style={{ marginBottom: 12 }}><h4>{who(id)}{id === userId && ' (you)'}</h4>{theirs.length ? theirs.slice(0, 5).map(t => <Line key={t.id} task={t} onEdit={onEdit} />) : <p style={{ fontSize: 13 }}>Nothing due.</p>}{theirs.length > 5 && <p style={{ fontSize: 12 }}>and {theirs.length - 5} more</p>}</div>
          })}
        </section>
        <section className="card" aria-label="Blocked and decisions">
          <h3 className="mb-2">Blocked, or needs a decision</h3>
          {attention.length === 0 && <p style={{ fontSize: 13, fontStyle: 'italic' }}>Nothing right now. Set a task to Waiting, or label it Decision, and it shows here.</p>}
          {attention.slice(0, 5).map(t => <Line key={t.id} task={t} onEdit={onEdit} note={isDecision(t) ? 'decision' : waitingOn(t).length ? `waiting on ${waitingOn(t)[0].title}` : t.follow_up_date ? `follow up ${format(parseISO(t.follow_up_date), 'd MMM')}` : 'waiting'} />)}
          {attention.length > 5 && <p style={{ fontSize: 12, marginTop: 6 }}>and {attention.length - 5} more</p>}
        </section>
      </div>

      <div className="business-two">
        <section className="card" aria-label="Active projects">
          <div className="flex items-center mb-2"><h3 style={{ flex: 1 }}>Active projects</h3><Link to="/business/projects" className="business-more">All <ChevronRight size={13} /></Link></div>
          {active.length === 0 && <p style={{ fontSize: 13, fontStyle: 'italic' }}>None running.</p>}
          {active.slice(0, 4).map(p => <Link key={p.id} to={`/business/projects?id=${p.id}`} style={{ display: 'block', textDecoration: 'none', padding: '8px 0' }}><strong style={{ fontSize: 14, color: 'var(--text)' }}>{p.name}</strong><ProjectProgress project={p} items={items} members={members} color={areaStyle(areas.find(a => a.id === p.area_id)).color} /></Link>)}
        </section>
        <section className="card" aria-label="Next milestones">
          <h3 className="mb-2">Next milestones</h3>
          {milestones.length === 0 && <p style={{ fontSize: 13, fontStyle: 'italic' }}>None with a date ahead.</p>}
          {milestones.map(t => <Line key={t.id} task={t} onEdit={onEdit} icon={<Flag size={12} color={areaStyle(areaOf(t)).color} style={{ flexShrink: 0, marginTop: 4 }} />} date />)}
        </section>
      </div>

      {areas.filter(a => a.money_on_overview).map(money)}

      <section className="card" aria-label="Business goals">
        <div className="flex items-center mb-2"><h3 style={{ flex: 1 }}>Goals</h3><Link to="/goals" className="business-more">Goals page <ChevronRight size={13} /></Link></div>
        {goals.length === 0 && <p style={{ fontSize: 13, fontStyle: 'italic' }}>Goals you put in the Business category on your Goals page show here.</p>}
        {goals.map(g => {
          const start = Number(g.metric_start) || 0, target = Number(g.metric_target), now = Number(g.metric_current ?? start), share = target !== start ? Math.min(100, Math.max(0, ((now - start) / (target - start)) * 100)) : null
          return (
            <div key={g.id} style={{ padding: '7px 0' }}>
              <p style={{ fontSize: 14, color: 'var(--text)' }}>{g.primary_goal} <small style={{ color: 'var(--text-3)' }}>· {g.level === 'yearly' ? g.year : `${g.quarter} ${g.year}`} · {who(g.user_id)}</small></p>
              {g.tracking_type === 'metric' && g.metric_target != null && share != null && <div className="flex items-center gap-2"><div style={{ flex: 1, height: 6, borderRadius: 3, background: 'var(--bg-3)' }}><div style={{ height: '100%', width: `${share}%`, borderRadius: 3, background: 'var(--business)' }} /></div><small>{now} of {target} {g.metric_unit || ''}</small></div>}
            </div>
          )
        })}
      </section>
      {sources.some(s => s.last_error) && <p role="alert" style={{ fontSize: 13, color: 'var(--danger)' }}>A linked Google Sheet couldn't be read. <Link to="/business/docs">See what happened</Link></p>}
    </div>
  )
}

function Line({ task, onEdit, note, date, icon }) {
  const late = dueState(task) === 'overdue'
  return (
    <button onClick={() => onEdit(task)} className="flex items-start gap-2" style={{ width: '100%', background: 'none', textAlign: 'left', padding: '5px 0' }}>
      {icon}<span style={{ flex: 1, minWidth: 0, fontSize: 13, color: 'var(--text)', lineHeight: 1.4 }}>{task.title}{note && <small style={{ display: 'block', color: 'var(--text-3)' }}>{note}</small>}</span>
      {task.due_date && <small style={{ flexShrink: 0, color: late ? 'var(--danger)' : 'var(--text-3)', marginTop: 2 }}>{late && 'was '}{format(parseISO(task.due_date), date ? 'd MMM yyyy' : 'EEE d MMM')}</small>}
    </button>
  )
}
