import { useId, useState } from 'react'
import { STATES, stateOf } from '../../lib/weekly'

// How did it go? Partly and Not done can't be saved without a reason.
export default function Answer({ task, start, onSave, save = 'Save', big, only, onCancel }) {
  const id = useId()
  const [state, setState] = useState(start || stateOf(task))
  const [note, setNote] = useState(task.notes || '')
  const [mine, setMine] = useState(!!task.noteIsMine)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const needs = state && state !== 'done', missing = needs && !note.trim()
  const same = state === stateOf(task) && note.trim() === (task.notes || '') && mine === !!task.noteIsMine

  async function submit(e) {
    e.preventDefault()
    setBusy(true); setError('')
    try { await onSave({ state, note, mine }) } catch (err) { setError(`That didn't save: ${err.message}`) }
    setBusy(false)
  }

  return (
    <form className={`wk-answer ${big ? 'big' : ''}`} onSubmit={submit}>
      <div role="group" aria-label={`How did it go: ${task.specific_task}`}>
        {STATES.filter(([s]) => !only || only.includes(s)).map(([s, name]) => <button type="button" key={s} aria-pressed={state === s} onClick={() => setState(s)}>{name}</button>)}
      </div>
      {state && <>
        <textarea id={id} rows={big ? 4 : 2} maxLength={1000} autoFocus={big || !!start} aria-label={needs ? 'What got in the way?' : 'Anything to remember?'} aria-required={!!needs}
          placeholder={needs ? 'What got in the way?' : 'Anything to remember? (optional)'} value={note} onChange={e => setNote(e.target.value)} />
        <div className="wk-save">
          {(big || start || !same) && <button className="btn btn-career" disabled={busy || missing}>{busy ? 'Saving…' : save}</button>}
          {onCancel && <button type="button" className="wk-link" onClick={onCancel}>Cancel</button>}
          {missing ? <span>Add a few words to {big ? 'carry on' : 'save'}.</span>
            : note.trim() && <label><input type="checkbox" checked={mine} onChange={e => setMine(e.target.checked)} /> Keep this note to myself</label>}
        </div>
      </>}
      {error && <p className="wk-error" role="alert">{error}</p>}
    </form>
  )
}
