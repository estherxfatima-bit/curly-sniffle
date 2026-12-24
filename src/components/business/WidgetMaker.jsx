import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChartBarBig, CircleGauge, Hash, List, X } from 'lucide-react'
import { PRIORITY_LEVELS, PRIORITY_LABELS } from '../../lib/constants'
import { BLANK, IDEAS, SHOWS, SPLITS, WHENS, nameFor } from '../../lib/customWidgets'

const ICONS = { list: List, number: Hash, bars: ChartBarBig, progress: CircleGauge }

// Make your own widget: pick the tasks and how to show them, and watch it change.
export default function WidgetMaker({ start, ctx, one, preview, style, onSave, onClose }) {
  const [w, setW] = useState({ ...BLANK, ...start })
  const box = useRef(null)
  const set = (k, v) => setW(x => ({ ...x, [k]: v }))
  useEffect(() => box.current?.focus(), [])
  useEffect(() => {
    const esc = e => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])
  const pick = (k, label, options) => <label><span>{label}</span><select value={w[k]} onChange={e => set(k, e.target.value)}>{options.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
  const labels = [...new Set(ctx.items.flatMap(t => t.labels || []))].sort((a, b) => a.localeCompare(b))

  return createPortal(
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={box} tabIndex={-1} className="modal business business-maker" style={style} role="dialog" aria-modal="true" aria-labelledby="maker-title">
        <header><h2 id="maker-title">{start ? 'Change this widget' : 'Make your own widget'}</h2><button className="btn-icon" aria-label="Close" onClick={onClose}><X size={16} /></button></header>
        <div className="business-maker-in">
          <form id="maker" onSubmit={e => { e.preventDefault(); onSave({ ...w, title: w.title.trim() }) }}>
            {!start && <fieldset><legend>Start from</legend><div className="flex wrap gap-1">{IDEAS.map(([name, idea]) => <button key={name} type="button" className="business-chip" onClick={() => setW({ ...BLANK, ...idea })}>{name}</button>)}</div></fieldset>}
            <fieldset><legend>Show as</legend><div className="business-maker-shows">{SHOWS.map(([id, name]) => { const Icon = ICONS[id]; return <button key={id} type="button" aria-pressed={w.show === id} onClick={() => set('show', id)}><Icon size={18} />{name}</button> })}</div></fieldset>
            <fieldset><legend>Which tasks</legend><div className="business-maker-picks">
              {pick('who', 'Person', [['', 'Anyone'], ['me', 'Me'], ...ctx.members.filter(m => m.user_id !== ctx.userId).map(m => [m.user_id, m.display_name]), ['nobody', 'Nobody yet']])}
              {!one && pick('area', 'Business', [['', 'All of them'], ...ctx.areas.map(a => [a.id, a.name])])}
              {pick('when', 'Due', WHENS)}
              {pick('priority', 'Priority', [['', 'Any'], ...PRIORITY_LEVELS.map(p => [p, PRIORITY_LABELS[p]])])}
              {labels.length > 0 && pick('label', 'Label', [['', 'Any'], ...labels.map(l => [l, l])])}
              {w.show !== 'progress' && pick('state', 'Finished?', [['open', 'Still to do'], ['done', 'Finished']])}
              {w.show === 'bars' && pick('by', 'One bar for each', SPLITS.filter(([id]) => !one || id !== 'area'))}
            </div></fieldset>
            <fieldset><legend><label htmlFor="maker-name">Name</label></legend><input id="maker-name" value={w.title} maxLength={60} placeholder={nameFor({ ...w, title: '' }, ctx)} onChange={e => set('title', e.target.value)} /></fieldset>
          </form>
          <div className="business-maker-preview"><p>How it will look</p><div inert>{preview(w)}</div></div>
        </div>
        <footer><p>Only you will see it.</p><button className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-business" form="maker">{start ? 'Save' : 'Add widget'}</button></footer>
      </div>
    </div>, document.body)
}
