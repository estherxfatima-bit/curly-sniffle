import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import '../../weekly.css'
import '../../finance.css'
import '../../assistant.css'
import useLockBodyScroll from '../../hooks/useLockBodyScroll'
import { lastMonth, loadNotes, loadOld, monthlyOn, needsCheck, unread } from '../../lib/assistant'
import { Side } from '../money/bits'
import Ask from './Ask'
import Knows from './Knows'

// Ask it something, and see and change what it knows about you.
export default function Assistant({ user, onClose }) {
  useLockBodyScroll()
  const [tab, setTab] = useState('ask'), [held, setHeld] = useState(null), [failed, setFailed] = useState(false)
  const load = useCallback(async () => {
    try { const [list, on, old] = await Promise.all([loadNotes(user.id), monthlyOn(user.id), loadOld(user.id)]); return { list, on, old } } catch (e) { console.error('[assistant]', e.message); return null }
  }, [user.id])
  const refresh = useCallback(async () => { const got = await load(); if (got) setHeld(got); setFailed(!got) }, [load])
  useEffect(() => {
    let live = true
    load().then(got => { if (live) { if (got) setHeld(got); setFailed(!got) } })
    return () => { live = false }
  }, [load])
  const todo = held ? held.list.filter(n => n.status === 'asked').length + needsCheck(held.list).length + (held.on && unread(held.list)[0] === lastMonth() ? 1 : 0) : 0
  return createPortal(
    <div className="as-over"><Side title="Ask AI" onClose={onClose}>
      <div className="wk-bar-top as-tabs"><div role="tablist" aria-label="Ask AI">{[['ask', 'Ask'], ['knows', 'What it knows']].map(([id, say]) => <button key={id} type="button" role="tab" aria-selected={tab === id} aria-pressed={tab === id} onClick={() => setTab(id)}>{say}{id === 'knows' && todo > 0 && <i>{todo}</i>}</button>)}</div></div>
      <div hidden={tab !== 'ask'}><Ask user={user} onKept={refresh} /></div>
      {tab === 'knows' && (held ? <Knows userId={user.id} held={held} refresh={refresh} /> : <p className="wk-empty">{failed ? <>That didn’t load. <button type="button" className="wk-link" onClick={refresh}>Try again</button></> : 'Loading…'}</p>)}
    </Side></div>, document.body)
}
