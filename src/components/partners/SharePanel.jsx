import { useSave } from '../../hooks/useSave'
import { Side } from '../money/bits'

// Choose which partners can see one thing of yours.
// already: people who can see it some other way, and why.
export default function SharePanel({ title, says, seeing, shares, already = {}, onShared, onClose }) {
  const { busy, note, run } = useSave(), { partners, viewers, names, share } = shares
  return (
    <Side title={title} onClose={onClose}>
      <div className="fd-fill">
        {note}
        <p className="wk-quiet">{says}</p>
        {partners.length ? <div className="fd-people">{partners.map(id => {
          const on = viewers.includes(id), why = already[id] || (on ? seeing : ''), name = names[id] || 'Your partner'
          return <p key={id}><span>{name}{why && <small>{why}</small>}</span>{!already[id] && (on
            ? <button type="button" className="wk-link" disabled={busy} aria-label={`Stop sharing with ${name}`} onClick={() => run(() => share(id, false))}>Stop sharing</button>
            : <button type="button" className="btn btn-career" disabled={busy} aria-label={`Share with ${name}`} onClick={() => run(async () => { await share(id, true); onShared(id) })}>Share</button>)}</p>
        })}</div> : <p className="wk-quiet">Add a partner on the Partners page first.</p>}
      </div>
    </Side>
  )
}
