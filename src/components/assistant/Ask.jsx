import { useEffect, useRef, useState } from 'react'
import { act, askAssistant, loadReminders, sayAction, undo } from '../../lib/assistant'
import { iso } from '../../lib/partners'
import { shiftDay } from '../../lib/todos'
import { useSave } from '../../hooks/useSave'
import FormattedAiText from '../shared/FormattedAiText'

const QUICK = ['What should I focus on today?', 'Help me plan this week', 'How am I doing with my goals?', 'Give me an idea I haven’t thought of', 'What am I missing?', 'What can wait?', 'What do my businesses need this week?']
const joined = l => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l.at(-1)}` : l[0])

// One thing it can do. Nothing happens without the yes, and most can be undone.
function Action({ userId, action, state, onState, onKept }) {
  const { busy, note, run } = useSave(), [say, done] = sayAction(action, iso(new Date()))
  if (state?.no) return <div className="as-act off"><p>{say}</p><button type="button" className="wk-link" onClick={() => onState(null)}>Bring back</button></div>
  return (
    <div className="as-act">
      <p>{say}</p>
      {state?.done ? <span role="status">{done}{state.undo && <button type="button" className="wk-link" disabled={busy} onClick={() => run(async () => { await undo(state.undo); onState(null); if (action.type === 'remember') onKept() })}>Undo</button>}</span>
        : <span><button type="button" className="wk-link" disabled={busy} onClick={() => onState({ no: true })}>No</button><button type="button" className="btn btn-career" disabled={busy} onClick={() => run(async () => { const back = await act(userId, action); onState({ done: true, undo: back }); if (action.type === 'remember') onKept() })}>{action.type === 'remember' ? 'Keep it' : 'Yes'}</button></span>}
      {note}
    </div>
  )
}

// Something that keeps rolling over or is due. None of these buttons use AI except the last.
function Reminder({ userId, r, onHelp }) {
  const { busy, note, run } = useSave(), [state, setState] = useState(null), today = iso(new Date()), tomorrow = shiftDay(today, 1)
  const go = (action, say) => run(async () => setState({ say, undo: await act(userId, action) }))
  return (
    <li><p><b>{r.name}</b> {r.says}.</p>{r.why && <small>{r.why}</small>}
      {state ? <div><span role="status">{state.say}</span>{state.undo && <button type="button" className="wk-link" disabled={busy} onClick={() => run(async () => { await undo(state.undo); setState(null) })}>Undo</button>}</div>
        : <div><button type="button" className="wk-link" disabled={busy} onClick={() => go(r.kind === 'B' ? { type: 'business_done', item_id: r.id, title: r.name } : { type: 'tick', kind: r.kind, row: r.row, ticksWeek: r.ticksWeek }, 'Done')}>It’s done</button>
          {r.kind === 'T' ? <button type="button" className="wk-link" disabled={busy} onClick={() => go({ type: 'move', todo: r.row, to: tomorrow }, 'Moved to tomorrow')}>Tomorrow</button>
            : r.kind === 'M' && <button type="button" className="wk-link" disabled={busy} onClick={() => go({ type: 'daily', title: r.name, due_date: today, link: { milestone_id: r.id, goal_id: r.row.goal_id } }, 'On today’s list')}>Add to today</button>}
          <button type="button" className="wk-link" disabled={busy} onClick={() => onHelp(`“${r.name}” ${r.says}. Help me get it moving or let it go.`)}>Help me with it</button></div>}
      {note}</li>
  )
}

export default function Ask({ user, onKept }) {
  const KEY = `askAI:${user.id}`
  const [chat, setChat] = useState(() => { try { const k = JSON.parse(localStorage.getItem(KEY)); return k && Date.now() - k.at < 12 * 36e5 ? k.chat : [] } catch { return [] } })
  const [text, setText] = useState(''), { busy, note, run } = useSave(), end = useRef(null), box = useRef(null)
  const [due, setDue] = useState([]), [all, setAll] = useState(false)
  useEffect(() => { let live = true; loadReminders(user.id).then(l => { if (live) setDue(l) }, () => {}); return () => { live = false } }, [user.id])
  useEffect(() => { try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now(), chat })) } catch { /* it just won't be here next time */ } }, [KEY, chat])
  useEffect(() => { if (chat.length) end.current?.scrollIntoView({ block: 'end' }) }, [chat.length, busy])

  const send = say => {
    const q = say.trim()
    if (!q || busy) return
    const before = chat
    setChat([...before, { role: 'user', text: q }]); setText('')
    run(async () => {
      try { const got = await askAssistant(user.id, q, before); setChat([...before, { role: 'user', text: q }, { role: 'assistant', ...got, states: {} }]) } catch (e) { setChat(before); setText(q); throw e }
    })
  }
  const mark = (i, n, state) => setChat(c => c.map((m, x) => (x === i ? { ...m, states: { ...m.states, [n]: state } } : m)))
  return (
    <div className="as-ask">
      {!chat.length && due.length > 0 && <section className="as-card as-due"><h3>Worth a look</h3><ul>{due.slice(0, all ? 10 : 3).map(r => <Reminder key={r.id} userId={user.id} r={r} onHelp={send} />)}</ul>{due.length > 3 && !all && <button type="button" className="wk-link" onClick={() => setAll(true)}>{Math.min(due.length, 10) - 3} more</button>}</section>}
      {!chat.length && <div className="as-start"><p>It reads your goals, to-dos, notes and businesses each time you ask. It can move things and tick them off too, once you say yes.</p>{QUICK.map(q => <button key={q} type="button" disabled={busy} onClick={() => send(q)}>{q}</button>)}</div>}
      {chat.map((m, i) => m.role === 'user' ? <p key={i} className="as-me">{m.text}</p> : (
        <div key={i} className="as-it">
          <FormattedAiText text={m.text} />
          {m.actions.map((a, n) => <Action key={n} userId={user.id} action={a} state={m.states?.[n]} onState={s => mark(i, n, s)} onKept={onKept} />)}
          {m.looked.length > 0 && <p className="as-saw">Looked at your {joined(m.looked.map(l => l.replace(/^your /, '')))}. {i === chat.length - 1 && <button type="button" className="wk-link" onClick={() => { setText('That’s not right. '); box.current?.focus() }}>Something’s wrong?</button>}</p>}
        </div>))}
      {busy && <p className="as-saw" role="status">Reading your plans…</p>}
      <div ref={end} />
      <form className="as-box" onSubmit={e => { e.preventDefault(); send(text) }}>
        {note}
        <textarea ref={box} aria-label="Ask something" rows={2} maxLength={4000} value={text} placeholder={chat.length ? 'Say something back' : 'Ask anything about your plans'} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(text) } }} />
        <div>{chat.length > 0 ? <button type="button" className="wk-link" disabled={busy} onClick={() => setChat([])}>Start again</button> : <span />}<button className="btn btn-career" disabled={busy || !text.trim()}>Ask</button></div>
      </form>
    </div>
  )
}
