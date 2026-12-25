import { useState } from 'react'

export const num = v => (v === '' || v == null ? null : Number(v))

// Runs a save, shows what went wrong in words, and stops a second tap while it runs.
export function useSave() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async work => {
    if (busy) return false
    setBusy(true); setError('')
    try { await work(); return true } catch (e) { setError(e.message); return false } finally { setBusy(false) }
  }
  return { busy, error, run, note: error ? <p className="wk-error" role="alert">{error}</p> : null }
}
