import { useState } from 'react'
import { Link } from 'react-router-dom'
import { format, addDays, parseISO } from 'date-fns'
import { ChevronRight, ExternalLink, FileText, Flag, Link2, Pin, Plus } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { areaStyle, byUrgency, dueState, familyName, googleEmbed, hasPhase83, involves, isDecision, openBlockers, paths } from '../../lib/business'
import { roleOn, rolesOf } from '../../lib/businessRoles'
import MoneyPanel from './MoneyPanel'
import OutcomesPanel from './OutcomesPanel'
import SourcePanel from './SourcePanel'
import ProjectProgress from './ProjectProgress'
import TaskRow from './TaskRow'

const iso = d => format(d, 'yyyy-MM-dd')

// One widget. area = the business it's on, or null for the company page, where
// it covers every business and says which one each line belongs to.
export default function Widgets({ id, area, space, spaces, data, userId, pulled, on }) {
  const inArea = list => (area ? list.filter(x => x.area_id === area.id) : list)
  const { areas, blockers } = data
  const members = area ? space.members : [...new Map(spaces.flatMap(s => s.members).map(m => [m.user_id, m])).values()]
  const items = inArea(data.items), open = items.filter(i => i.kind === 'task' && !i.done).sort(byUrgency)
  const waitingOn = t => openBlockers(t, blockers, data.items)
  const membersOf = t => spaces.find(s => s.id === t.space_id)?.members || members
  const areaOf = t => areas.find(a => a.id === t.area_id)
  const nameOf = uid => members.find(m => m.user_id === uid)?.display_name
  const today = iso(new Date())
  const all = quick => (area ? `/business/${area.id}/tasks${quick ? `?view=${quick}` : ''}` : `/business/tasks${quick ? `?view=${quick}` : ''}`)
  const rows = (list, { max = 5, empty, to }) => <>
    {list.length === 0 && <Empty>{empty}</Empty>}
    {list.slice(0, max).map(t => <TaskRow key={t.id} item={t} area={areaOf(t)} members={membersOf(t)} pulled={pulled} showArea={!area} brief waitingOn={waitingOn(t)} onToggle={on.toggle} onEdit={on.edit} onPull={on.pull} onGive={on.give} />)}
    {list.length > max && <Link className="business-more" style={{ marginTop: 10 }} to={to}>{list.length - max} more <ChevronRight size={13} /></Link>}
  </>
  const line = (t, right, icon) => (
    <button key={t.id} className="business-row" onClick={() => on.edit(t)}>{icon}<span>{t.title}{!area && <small>{areaOf(t)?.name}</small>}</span><small>{right}</small></button>
  )

  if (id === 'next') return <Box title="Next up" more={[all(), `All ${open.length}`]}>{rows(open, { empty: 'Nothing lined up. Add a task to get going.', to: all() })}</Box>
  if (id === 'mine') { const list = open.filter(t => involves(t, userId)); return <Box title="My tasks" more={[all('mine'), `All ${list.length}`]}>{rows(list, { empty: 'Nothing with your name on it.', to: all('mine') })}</Box> }
  if (id === 'overdue') { const list = open.filter(t => dueState(t) === 'overdue'); return <Box title="Overdue">{rows(list, { empty: 'Nothing overdue.', to: all('overdue') })}</Box> }
  if (id === 'waiting') { const list = open.filter(t => t.stage === 'waiting' || waitingOn(t).length); return <Box title="Waiting on something">{rows(list, { max: 4, empty: 'Nothing is held up.', to: all('waiting') })}</Box> }
  if (id === 'decisions') return <Box title="Decisions to make">{rows(open.filter(isDecision), { empty: 'None. Label a task Decision and it shows here.', to: all() })}</Box>

  if (id === 'week') {
    const until = iso(addDays(new Date(), 7)), week = open.filter(t => t.due_date >= today && t.due_date <= until).sort((a, b) => (a.due_date < b.due_date ? -1 : 1))
    const days = [...new Set(week.map(t => t.due_date))]
    return (
      <Box title="Next 7 days">
        {week.length === 0 && <Empty>Nothing due this week.</Empty>}
        {days.map(d => (
          <div key={d} className="business-day">
            <p><strong>{format(parseISO(d), 'd')}</strong>{d === today ? 'Today' : format(parseISO(d), 'EEE')}</p>
            <div>{week.filter(t => t.due_date === d).map(t => line(t, nameOf(t.owner_id) || 'No owner', t.is_milestone && <Flag size={12} color={areaStyle(areaOf(t)).color} />))}</div>
          </div>
        ))}
      </Box>
    )
  }
  if (id === 'milestones') {
    const list = open.filter(t => t.is_milestone && t.due_date).sort((a, b) => (a.due_date < b.due_date ? -1 : 1))
    return <Box title="Milestones">{list.length === 0 && <Empty>None with a date yet. Tick Milestone on a task to add one.</Empty>}{list.slice(0, 6).map(t => line(t, <span style={{ color: t.due_date < today ? 'var(--danger)' : undefined }}>{t.due_date < today && 'was '}{format(parseISO(t.due_date), 'd MMM yyyy')}</span>, <Flag size={13} color={areaStyle(areaOf(t)).color} />))}</Box>
  }
  if (id === 'done') {
    const from = addDays(new Date(), -14).toISOString(), list = items.filter(t => t.kind === 'task' && t.done && t.done_at >= from).sort((a, b) => (a.done_at < b.done_at ? 1 : -1))
    return <Box title="Finished lately">{list.length === 0 && <Empty>Nothing ticked off in the last 14 days.</Empty>}{list.slice(0, 6).map(t => line(t, [nameOf(t.done_by || t.owner_id), format(parseISO(t.done_at), 'd MMM')].filter(Boolean).join(', ')))}</Box>
  }
  if (id === 'projects') {
    const list = inArea(data.projects).filter(p => p.status === 'active' || p.status === 'planned')
    return (
      <Box title="Projects" more={area && [paths.area(area.id, 'projects'), 'All']}>
        {list.length === 0 && <Empty>None running.</Empty>}
        {list.slice(0, 4).map(p => <Link key={p.id} to={paths.project(p)} className="business-project"><strong>{p.name}</strong><ProjectProgress project={p} items={data.items} members={members} color={areaStyle(areaOf(p)).color} /></Link>)}
      </Box>
    )
  }
  if (id === 'people') {
    const people = [...members.map(m => [m.user_id, m.display_name]), [null, 'No owner']].map(([uid, name]) => {
      const theirs = open.filter(t => (uid ? involves(t, uid) : !t.owner_id))
      return { uid, name, total: theirs.length, late: theirs.filter(t => dueState(t) === 'overdue').length }
    }), most = Math.max(1, ...people.map(p => p.total))
    return (
      <Box title="Who has what" more={['/business/review', 'Weekly review']}>
        {people.map(p => (
          <div key={p.uid || 'none'} style={{ padding: '7px 0' }}>
            <p className="flex justify-between" style={{ fontSize: 14, color: 'var(--text)' }}><span>{p.name}{p.uid === userId && ' (you)'}</span><span>{p.total} open{p.late > 0 && <span style={{ color: 'var(--danger)' }}>, {p.late} overdue</span>}</span></p>
            <div className="business-meter"><i style={{ width: `${(p.total / most) * 100}%` }} /></div>
          </div>
        ))}
      </Box>
    )
  }
  if (id === 'roles') return (
    <Box title="Who does what" more={[paths.area(area.id, 'settings'), 'Edit roles']}>
      {rolesOf(area).length === 0 && <Empty>No roles yet. Add them in Settings, and new tasks go to the right person.</Empty>}
      {rolesOf(area).map(r => { const n = open.filter(t => roleOn(area, t.labels)?.id === r.id).length; return <div key={r.id} className="business-row"><span>{r.name}<small>{nameOf(r.owner_id) || 'Nobody yet'}</small></span><small>{n ? `${n} open` : 'None open'}</small></div> })}
    </Box>
  )
  if (id === 'dump') return <Dump area={area} space={space} spaces={area ? [space] : spaces} userId={userId} split={hasPhase83(areas)} count={data.dumps.filter(d => !hasPhase83(areas) || (area ? d.area_id === area.id : !d.area_id)).length} on={on} />
  if (id === 'meetings') {
    const list = [...(area ? inArea(data.meetings) : data.meetings)].reverse(), base = area ? paths.area(area.id, 'notes') : '/business/notes'
    return (
      <Box title="Meetings" more={[base, 'Write one up']}>
        {list.length === 0 && <Empty>None recorded yet.</Empty>}
        {list.slice(0, 5).map(m => { const left = data.items.filter(i => i.meeting_id === m.id && !i.done).length; return <Link key={m.id} to={paths.meeting(m)} className="business-row"><span>{m.title}{left > 0 && <small>{left} still to do from it</small>}</span><small>{format(parseISO(m.held_on), 'd MMM')}</small></Link> })}
      </Box>
    )
  }
  if (id === 'notes') {
    const list = items.filter(i => i.kind === 'note')
    return (
      <Box title="Keep in mind" action={area && <button className="btn btn-xs btn-ghost" onClick={() => on.add({ kind: 'note', area_id: area.id })}><Plus size={12} /> Add</button>}>
        {list.length === 0 && <Empty>Nothing noted.</Empty>}
        {list.map(n => <button key={n.id} className="business-row" onClick={() => on.edit(n)}><Pin size={13} color={areaStyle(areaOf(n)).color} /><span>{n.title}{(n.detail || !area) && <small>{n.detail || areaOf(n)?.name}</small>}</span></button>)}
      </Box>
    )
  }
  if (id === 'docs') {
    const list = items.filter(i => i.kind === 'link')
    return (
      <Box title="Docs and links" action={area && <button className="btn btn-xs btn-ghost" onClick={() => on.add({ kind: 'link', area_id: area.id })}><Plus size={12} /> Add</button>}>
        {list.length === 0 && <Empty>Paste a Google Sheet, Doc or any link to keep it here.</Empty>}
        {list.map(l => (googleEmbed(l.url)
          ? <Link key={l.id} to={paths.doc(l)} className="business-row"><FileText size={14} color={areaStyle(areaOf(l)).color} /><span>{l.title}</span></Link>
          : <a key={l.id} href={l.url} target="_blank" rel="noreferrer" className="business-row"><Link2 size={14} color={areaStyle(areaOf(l)).color} /><span>{l.title}</span><ExternalLink size={12} aria-label="Opens in a new tab" /></a>))}
      </Box>
    )
  }
  if (id === 'money') {
    const shown = area ? [area] : areas.filter(a => a.money_on_overview)
    if (!shown.length) return <Box title="Money in and out"><Empty>Add figures under Numbers in one of your businesses.</Empty></Box>
    return <div style={{ display: 'grid', gap: 16 }}>{shown.map(a => <MoneyPanel key={a.id} area={a} rows={data.months.filter(m => m.area_id === a.id)} onSave={v => on.saveMonth(a.id, v)} onDelete={on.deleteMonth} onSource={money_source => on.saveArea(a.id, { money_source })} />)}</div>
  }
  if (id === 'results') return <OutcomesPanel area={area} spaceId={space.id} outcomes={inArea(data.outcomes)} weeks={data.outcomeWeeks} sources={data.sources} onChanged={on.reload} />
  if (id === 'sheet') {
    const list = inArea(data.sources)
    if (!list.length) return <Box title="Linked Google Sheet"><Empty>None linked. Add a sheet under Docs, open it, then press Read a summary.</Empty></Box>
    return <div style={{ display: 'grid', gap: 16 }}>{list.map(s => <SourcePanel key={s.id} source={s} docId={data.items.find(i => i.kind === 'link' && i.url?.includes(s.sheet_id))?.id} compact onChanged={on.reload} />)}</div>
  }
  if (id === 'goals') return (
    <Box title="Goals" more={['/goals', 'Goals page']}>
      {data.goals.length === 0 && <Empty>Goals you put in the Business category on your Goals page show here.</Empty>}
      {data.goals.map(g => {
        const start = Number(g.metric_start) || 0, target = Number(g.metric_target), now = Number(g.metric_current ?? start)
        const share = g.tracking_type === 'metric' && g.metric_target != null && target !== start ? Math.min(100, Math.max(0, ((now - start) / (target - start)) * 100)) : null
        return <div key={g.id} style={{ padding: '7px 0' }}><p style={{ fontSize: 14, color: 'var(--text)' }}>{g.primary_goal} <small style={{ color: 'var(--text-3)' }}>{g.level === 'yearly' ? g.year : `${g.quarter} ${g.year}`}, {nameOf(g.user_id)}</small></p>{share != null && <><div className="business-meter"><i style={{ width: `${share}%` }} /></div><small>{now} of {target} {g.metric_unit || ''}</small></>}</div>
      })}
    </Box>
  )
  return null
}

function Box({ title, more, action, children }) {
  return (
    <section className="card" aria-label={title}>
      <div className="flex items-center gap-2 mb-2"><h3 style={{ flex: 1 }}>{title}</h3>{action}{more && <Link to={more[0]} className="business-more">{more[1]} <ChevronRight size={13} /></Link>}</div>
      {children}
    </section>
  )
}
const Empty = ({ children }) => <p style={{ fontSize: 13, padding: '4px 0' }}>{children}</p>

function Dump({ area, space, spaces, userId, split, count, on }) {
  const [text, setText] = useState('')
  const [into, setInto] = useState(space.id)
  async function save(e) {
    e.preventDefault()
    const body = text.trim().slice(0, 2000)
    if (!body) return
    const { error } = await supabase.from('business_dumps').insert({ space_id: into, ...(split ? { area_id: area?.id || null } : {}), body })
    if (error) { on.fail(`Couldn't save that, so it's still in the box: ${error.message}`); return }
    setText('')
    on.reload()
  }
  return (
    <Box title="Brain dump" more={[area ? paths.area(area.id, 'notes') : '/business/notes', count ? `${count} to sort` : 'Open']}>
      <p style={{ fontSize: 13, marginBottom: 10 }}>Jot it down now, sort it later.</p>
      <form onSubmit={save} className="flex gap-2"><input value={text} onChange={e => setText(e.target.value)} aria-label="Something on your mind" placeholder="Ask about the spare keys" /><button className="btn btn-business btn-sm" disabled={!text.trim()}>Save</button></form>
      {spaces.length > 1 && <div className="flex items-center gap-1 wrap" role="group" aria-label="Who can see it" style={{ marginTop: 10 }}>{spaces.map(s => <button key={s.id} type="button" className="business-chip" aria-pressed={into === s.id} onClick={() => setInto(s.id)}>{familyName(s, userId)}</button>)}</div>}
    </Box>
  )
}
