import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { num, useSave } from '../../hooks/useSave'
import { sanitizeAmountInput } from '../../lib/financeUtils'

export function Pick({ label, value, onChange, options, on }) {
  return <span className={`wk-pick ${on ? 'on' : ''}`}><select aria-label={label} value={value} onChange={e => onChange(e.target.value)}>{options.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return <option key={v} value={v}>{t}</option> })}</select></span>
}

function Field({ f, value, set, first }) {
  const props = { id: `mo-${f.key}`, value: value ?? '', autoFocus: first, onChange: e => set(e.target.value) }
  if (f.type === 'check') return <label className="mo-check"><input type="checkbox" checked={!!value} onChange={e => set(e.target.checked)} />{f.label}</label>
  return (
    <div className="mo-field">
      <label htmlFor={props.id}>{f.label}</label>
      {f.type === 'select' ? <select {...props} autoFocus={undefined}>{f.options.map(o => <option key={o}>{o}</option>)}</select>
        : f.type === 'date' ? <input {...props} type="date" />
          : ['money', 'rate', 'day'].includes(f.type) ? <span className="mo-unit">{f.type === 'money' && <i>£</i>}<input {...props} inputMode={f.type === 'day' ? 'numeric' : 'decimal'} onChange={e => set(f.type === 'day' ? e.target.value.replace(/\D/g, '').slice(0, 2) : sanitizeAmountInput(e.target.value))} />{f.type === 'rate' && <i>%</i>}</span>
            : <input {...props} maxLength={120} />}
      {f.hint && <small>{f.hint}</small>}
    </div>
  )
}

// One form for everything on the page. need: this field can't be left empty.
export function Form({ fields, start = {}, say = 'Save', onSave, onDelete, onClose, children }) {
  const [row, setRow] = useState(() => Object.fromEntries(fields.map(f => [f.key, start[f.key] ?? f.start ?? (f.type === 'check' ? false : '')])))
  const [sure, setSure] = useState(false)
  const { busy, note, run } = useSave()
  const shown = fields.filter(f => !f.when || f.when(row))
  const day = shown.find(f => f.type === 'day' && row[f.key] !== '' && (row[f.key] < 1 || row[f.key] > 31))
  const missing = day || shown.find(f => f.need && (f.type === 'money' ? !(Number(row[f.key]) > 0 || (f.zero && row[f.key] !== '')) : !String(row[f.key]).trim()))
  const save = async e => {
    e.preventDefault()
    if (missing) return
    const out = Object.fromEntries(shown.map(f => [f.key, ['money', 'rate', 'day'].includes(f.type) ? num(row[f.key]) : f.type === 'date' ? row[f.key] || null : f.type === 'check' ? !!row[f.key] : String(row[f.key]).trim()]))
    if (await run(() => onSave(out))) onClose?.()
  }
  return (
    <form className="mo-form" onSubmit={save}>
      <div>{shown.map((f, i) => <Field key={f.key} f={f} first={i === 0} value={row[f.key]} set={v => setRow(r => ({ ...r, [f.key]: v }))} />)}</div>
      {children}{note}
      <footer>
        <button className="btn btn-career" disabled={busy || !!missing}>{say}</button>
        <button type="button" className="wk-link" onClick={onClose}>Cancel</button>
        {day ? <span>The day is a number from 1 to 31.</span> : null}
        {onDelete && (sure ? <button type="button" className="wk-link mo-danger" disabled={busy} onClick={async () => { if (await run(onDelete)) onClose?.() }}>Yes, delete it for good</button> : <button type="button" className="wk-link mo-last" onClick={() => setSure(true)}>Delete</button>)}
      </footer>
    </form>
  )
}

export const Bar = ({ pct, colour, mark, label }) => <div className="mo-bar" role="img" aria-label={label}><i style={{ width: `${Math.max(0, Math.min(100, pct || 0))}%`, background: colour }} />{mark != null && <em style={{ left: `${mark}%` }} />}</div>

export function Side({ title, onClose, children }) {
  useEffect(() => { // wherever the cursor is
    const key = e => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  })
  return <div className="wk-side" onClick={e => e.target === e.currentTarget && onClose()}><aside className="wk mo" role="dialog" aria-modal="true" aria-label={title}><header><h2>{title}</h2><button aria-label="Close" autoFocus onClick={onClose}><X size={22} /></button></header>{children}</aside></div>
}
