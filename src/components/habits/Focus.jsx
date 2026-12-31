import { useSave } from '../../hooks/useSave'
import { Side } from '../money/bits'
import { HabitPicture } from '../shared/Drawn'

// Which ones you're working on. The rest wait with their history kept.
export default function Focus({ habits, counts, onRest, onClose }) {
  const { busy, note, run } = useSave(), on = habits.filter(h => !h.resting).length
  return (
    <Side title="Choose your focus" onClose={onClose}>
      <div className="fd-fill">
        <p className="wk-quiet">Three at a time tends to be easier to keep, but have as many as you like. Resting ones keep their history and don’t remind you.</p>
        {note}
        <ul className="hb-pick">{habits.map(h => <li key={h.id}><label><input type="checkbox" role="switch" checked={!h.resting} disabled={busy} onChange={() => run(() => onRest(h, !h.resting))} /><HabitPicture emoji={h.emoji} size={34} /><span><b>{h.name}</b><small>{h.resting ? 'Resting, done' : 'Done'} {counts[h.id] || 0} time{counts[h.id] === 1 ? '' : 's'}</small></span></label></li>)}</ul>
        <footer className="hb-foot"><span>{on} on the go</span><button type="button" className="btn btn-career" onClick={onClose}>Done</button></footer>
      </div>
    </Side>
  )
}
