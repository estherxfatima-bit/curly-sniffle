import { useAutosave } from '../../hooks/useAutosave'

// A text box that grows with what's in it and saves itself.
export default function Writing({ label, value, placeholder, rows, onSave, quiet, wide = 90 }) {
  const { text, change, flush, state } = useAutosave(value, onSave)
  const lines = text.split('\n').reduce((n, l) => n + 1 + Math.floor(l.length / wide), 0)
  return (
    <label className={`learn-writing ${quiet ? 'quiet' : ''}`}>
      <span><b className={quiet ? 'sr-only' : ''}>{label}</b><em role="status">{state}</em></span>
      <textarea value={text} rows={Math.max(rows, lines + (quiet ? 1 : 0))} placeholder={placeholder} onChange={e => change(e.target.value)} onBlur={flush} />
    </label>
  )
}
