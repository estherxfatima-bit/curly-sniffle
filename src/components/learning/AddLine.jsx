import { useState } from 'react'

export default function AddLine({ placeholder, onAdd }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault()
    if (!text.trim() || busy) return
    setBusy(true)
    try { await onAdd(text.trim()); setText('') } catch { /* the page shows why */ }
    setBusy(false)
  }
  return <form className="learn-add" onSubmit={submit}><input aria-label={placeholder} value={text} onChange={e => setText(e.target.value)} placeholder={placeholder} /><button className="btn btn-learn" disabled={!text.trim() || busy}>Add</button></form>
}
