import { useState } from 'react'
import { howItWent, live, stateOf, unanswered } from '../../lib/weekly'
import Answer from './Answer'

const SAID = { partly: 'Partly', not_done: 'Not done' }

// One unanswered task at a time, then what's going into the week after.
export default function LookBack({ tasks, inNext, nextName, onAnswer, onBring, onReview, onClose }) {
  const [queue] = useState(() => unanswered(tasks).map(t => t.id))
  const [at, setAt] = useState(0)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')
  const task = tasks.find(t => t.id === queue[at]), left = live(tasks).filter(t => ['partly', 'not_done'].includes(stateOf(t)) && !t.recurring), waiting = left.filter(t => !inNext(t))
  const done = live(tasks).filter(t => t.complete).length

  async function bring(list) {
    setBusy(list.length > 1 ? 'all' : list[0].id); setError('')
    try { for (const t of list) await onBring(t) } catch (e) { setError(`That didn't work: ${e.message}`) }
    setBusy(null)
  }

  return (
    <section className="wk-back" aria-label="Look back on the week">
      {task ? <>
        <p className="wk-step">Look back on the week, {at + 1} of {queue.length}</p>
        <h1>{task.specific_task}</h1>
        {howItWent(task) && <p>{howItWent(task)}</p>}
        <Answer key={task.id} big task={task} save={at + 1 < queue.length ? 'Next' : 'Finish'} onSave={async a => { await onAnswer(task, a); setAt(at + 1) }} />
        <p className="wk-turn">{at > 0 && <button type="button" className="wk-link" onClick={() => setAt(at - 1)}>Back</button>}<button type="button" className="wk-link" onClick={onClose}>Finish this later</button></p>
      </> : <>
        <p className="wk-step">Look back on the week</p>
        <h1>{done} of {live(tasks).length} done</h1>
        <p>{left.length ? 'Every task has an answer. Choose what goes into the next week.' : 'Every task has an answer.'}</p>
        <p className="wk-turn"><button type="button" className="btn btn-career" onClick={onClose}>Done</button><button type="button" className="wk-link" onClick={onReview}>Write a weekly review</button></p>
      </>}
      {left.length > 0 && <div className="wk-next">
        <header><h2>For {nextName}</h2>{waiting.length > 1 && <button type="button" className="wk-link" disabled={!!busy} onClick={() => bring(waiting)}>Bring in all {waiting.length}</button>}</header>
        {left.map(t => <div key={t.id}><p><b>{t.specific_task}</b><small>{SAID[stateOf(t)]}. {t.notes}</small></p>{inNext(t) ? <span>Added</span> : <button type="button" className="wk-link" disabled={!!busy} aria-label={`Bring in ${t.specific_task}`} onClick={() => bring([t])}>Bring in</button>}</div>)}
        {error && <p className="wk-error" role="alert">{error}</p>}
      </div>}
    </section>
  )
}
