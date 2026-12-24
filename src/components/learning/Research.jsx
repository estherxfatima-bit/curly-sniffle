import { useEffect, useState } from 'react'
import { useSteps } from '../../hooks/useSteps'
import { RESEARCH, inOrder, table, write } from '../../lib/learning'
import AddLine from './AddLine'
import StepRow from './StepRow'

// Things to look into. They sit in one hidden, private topic, and any of them
// can become a folder of its own with its notes and links.
export default function Research({ list, userId, aiEnabled, onList, onStarted }) {
  const [items, setItems] = useState(list ? undefined : [])
  const [files, setFiles] = useState([])
  const [open, setOpen] = useState(null)
  const [problem, setProblem] = useState('')
  const { update, remove, move } = useSteps(items || [], setItems, setProblem)
  const listId = list?.id

  useEffect(() => {
    if (!listId) return
    let live = true
    async function load() {
      const steps = await write(table('steps').select('*').eq('track_id', listId))
      const links = steps.length ? await write(table('attachments').select('*').in('step_id', steps.map(s => s.id)).order('created_at')) : []
      if (live) { setItems(inOrder(steps)); setFiles(links) }
    }
    load().catch(() => live && setProblem("Your research list didn't load. Refresh the page."))
    return () => { live = false }
  }, [listId])

  async function add(title) {
    try {
      let to = list
      if (!to) { to = await write(table('tracks').insert({ user_id: userId, name: 'To research', category: RESEARCH, private: true }).select().single()); onList(to) }
      const step = await write(table('steps').insert({ track_id: to.id, title, sort_order: Math.max(-1, ...(items || []).map(s => s.sort_order)) + 1 }).select().single())
      setItems(l => [...(l || []).filter(s => s.id !== step.id), step]); setProblem('')
    } catch (e) { setProblem(e.message); throw e }
  }
  async function start(step) {
    try {
      const track = await write(table('tracks').insert({ user_id: userId, name: step.title, category: 'Other', status: 'In progress' }).select().single())
      const kept = step.notes || step.reflection_notes || files.some(f => f.step_id === step.id)
      if (kept) await write(table('steps').update({ track_id: track.id, title: 'First research', sort_order: 0, status: 'In progress' }).eq('id', step.id))
      else await write(table('steps').delete().eq('id', step.id))
      onStarted(track)
    } catch (e) { setProblem(e.message) }
  }
  const shown = items && [...items.filter(s => s.status !== 'Done'), ...items.filter(s => s.status === 'Done')]
  return (
    <section className="card learn-research" aria-label="To research">
      <h3>To research</h3>
      {problem && <p className="look-problem" role="alert">{problem}</p>}
      {items && !items.length && <p className="learn-none">Topics you want to look into. When one gets serious, turn it into a folder.</p>}
      {shown?.length > 0 && <ul className="learn-steps">{shown.map(s => (
        <StepRow key={s.id} step={s} files={files.filter(f => f.step_id === s.id)} modules={[]} first={items[0] === s} last={items.at(-1) === s} open={open === s.id} onOpen={() => setOpen(open === s.id ? null : s.id)}
          aiEnabled={aiEnabled} userId={userId} onUpdate={update} onDelete={remove} onMove={move} onFiles={setFiles} onStart={() => start(s)} />
      ))}</ul>}
      {items && <AddLine placeholder="Add a topic" onAdd={add} />}
    </section>
  )
}
