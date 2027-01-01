import { useState } from 'react'
import { useSave } from '../../hooks/useSave'
import { Chips } from '../food/bits'
import { Side } from '../money/bits'

// How many you want to post, and whether someone else makes some of it.
export function Ways({ week, person, onSave, onClose }) {
  const [n, setN] = useState(week), [who, setWho] = useState(person), { busy, note, run } = useSave()
  return (
    <Side title="How you work" onClose={onClose}>
      <form className="fd-form" onSubmit={e => { e.preventDefault(); run(async () => { await onSave({ week: n, person: who.trim() }); onClose() }) }}>
        <div><p>How many do you want to post a week?</p><Chips label="How many a week" options={[[0, 'No number'], ...[1, 2, 3, 4, 5, 7].map(x => [x, String(x)])]} on={n} pick={setN} /></div>
        <label>Does someone make or edit your posts?<input maxLength={24} placeholder="Their name" value={who} onChange={e => setWho(e.target.value)} /><small>Your board gets a step for what’s with them. Leave it empty if it’s just you.</small></label>
        {note}<footer><button className="btn btn-career" disabled={busy}>Save</button><button type="button" className="wk-link" onClick={onClose}>Cancel</button></footer>
      </form>
    </Side>
  )
}

export function NewSeries({ topics, taken, onSave, onClose }) {
  const [name, setName] = useState(''), [topic, setTopic] = useState(''), [text, setText] = useState(''), { busy, note, run } = useSave()
  const parts = text.split('\n').map(x => x.trim()).filter(Boolean).slice(0, 30), clash = taken.some(t => t.toLowerCase() === name.trim().toLowerCase())
  return (
    <Side title="Start a series" onClose={onClose}>
      <form className="fd-form" onSubmit={e => { e.preventDefault(); run(async () => { await onSave(name.trim(), topic || null, parts); onClose() }) }}>
        <label>Name<input required maxLength={60} placeholder="Bedroom makeover" value={name} onChange={e => setName(e.target.value)} />{clash && <small>You already have a series called this.</small>}</label>
        <label>Topic<select value={topic} onChange={e => setTopic(e.target.value)}><option value="">No topic</option>{topics.map(t => <option key={t.id}>{t.name}</option>)}</select></label>
        <label>The parts, one on each line<textarea rows={7} maxLength={3000} placeholder={'The before\nChoosing wallpaper\nThe reveal'} value={text} onChange={e => setText(e.target.value)} /></label>
        {note}<footer><button className="btn btn-career" disabled={busy || !name.trim() || clash || parts.length < 2}>{parts.length > 1 ? `Add ${parts.length} parts` : 'Add the parts'}</button><button type="button" className="wk-link" onClick={onClose}>Cancel</button></footer>
      </form>
    </Side>
  )
}
