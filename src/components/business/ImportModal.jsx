import { useState } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import useLockBodyScroll from '../../hooks/useLockBodyScroll'
import { supabase } from '../../lib/supabase'
import { planImport, plain, subtaskOf } from '../../lib/asanaImport'

const LABEL = { new: 'New task', subtask: 'New subtask', match: 'Already here', skip: 'Left out', blocked: 'Never brought in' }
const csv = rows => rows.map(r => r.map(v => { const s = String(v ?? ''); return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"` }).join(',')).join('\n')

// Check first, then bring in. The original file is kept, and every row that was
// left out is listed with the reason.
export default function ImportModal({ space, userId, areas, items, sections, onDone, onClose }) {
  useLockBodyScroll()
  const [areaId, setAreaId] = useState(areas[0]?.id)
  const [file, setFile] = useState(null)
  const [off, setOff] = useState([])
  const [show, setShow] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const plan = file ? planImport(file.text, { items, areaId, members: space.members }) : null
  const rows = plan?.rows || []
  const count = a => rows.filter(r => r.action === a).length
  const coming = rows.filter(r => ['new', 'subtask'].includes(r.action) && !off.includes(r.n) && !(r.under && off.includes(r.under.n)))
  const reportRows = () => rows.map(r => ({ name: r.action === 'blocked' ? '(hidden)' : r.raw, section: r.section, result: coming.includes(r) ? 'Brought in' : r.action === 'match' ? 'Already here' : 'Left out', reason: coming.includes(r) ? r.reason : r.reason || (off.includes(r.n) ? 'Unticked' : 'Parent task unticked') }))

  async function bring() {
    setBusy(true); setError('')
    try {
      // The kept copy leaves out rows that look like logins, so they're never stored here.
      const secret = count('blocked') > 0
      const kept = secret ? csv([['Name', 'Section', 'Assignee', 'Start', 'Due', 'Completed', 'Parent', 'Labels', 'Notes'], ...rows.filter(r => r.action !== 'blocked').map(r => [r.raw, r.section, r.who, r.start, r.due, r.doneAt, r.parent, r.labels.join('; '), r.notes])]) : file.text
      const path = `${space.id}/imports/${crypto.randomUUID()}-asana.csv`
      const up = await supabase.storage.from('business-files').upload(path, new Blob([kept], { type: 'text/csv' }))
      if (up.error) throw new Error(`couldn't keep a copy of the file, so nothing was brought in (${up.error.message})`)
      const names = [...new Set(coming.filter(r => r.action === 'new' && r.section).map(r => r.section))]
      const known = sections.filter(s => s.area_id === areaId)
      const fresh = names.filter(n => !known.some(s => plain(s.name) === plain(n)))
      let made = []
      if (fresh.length) {
        const res = await supabase.from('business_sections').insert(fresh.map((name, i) => ({ space_id: space.id, area_id: areaId, name: name.slice(0, 80), sort_order: known.length + i }))).select()
        if (res.error) throw new Error(res.error.message)
        made = res.data
      }
      const sectionOf = n => [...known, ...made].find(s => plain(s.name) === plain(n.slice(0, 80)))?.id || null
      const subs = r => coming.filter(s => s.action === 'subtask' && (s.under ? s.under === r : false)).map(subtaskOf)
      const tasks = coming.filter(r => r.action === 'new').map(r => ({
        space_id: space.id, area_id: areaId, title: r.title, detail: r.notes || null, section_id: sectionOf(r.section), owner_id: r.owner, priority_level: r.priority, labels: r.labels,
        start_date: r.start && r.due && r.start > r.due ? null : r.start, due_date: r.due, subtasks: subs(r), done: r.done, stage: r.done ? 'done' : 'todo', done_at: r.doneAt, external_ref: r.ref, created_by: userId,
      }))
      if (tasks.length) { const { error: err } = await supabase.from('business_items').insert(tasks); if (err) throw new Error(err.message) }
      const onto = [...new Set(coming.filter(s => s.action === 'subtask' && s.item).map(s => s.item))]
      const later = await Promise.all(onto.map(item => supabase.from('business_items').update({ subtasks: [...(item.subtasks || []), ...coming.filter(s => s.action === 'subtask' && s.item === item).map(subtaskOf)] }).eq('id', item.id)))
      const failed = later.filter(r => r.error).length
      const report = { rows: reportRows(), copy: secret ? 'Copy kept without the login rows' : 'Original kept' }
      const log = await supabase.from('business_imports').insert({ space_id: space.id, file_name: file.name, archive_path: path, report })
      setResult({ tasks: tasks.length, subs: coming.length - tasks.length, failed, report, logged: !log.error })
      await onDone()
    } catch (e) { setError(`That didn't work: ${e.message}. You can try again: anything already brought in is recognised and won't be doubled.`) }
    setBusy(false)
  }
  function download() {
    const list = result?.report.rows || reportRows()
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv([['Asana task', 'Section', 'Result', 'Reason'], ...list.map(r => [r.name, r.section, r.result, r.reason])])], { type: 'text/csv' }))
    a.download = 'import-report.csv'; a.click(); URL.revokeObjectURL(a.href)
  }

  return createPortal(
    <div className="modal-overlay" onClick={busy ? undefined : onClose}>
      <div className="modal" role="dialog" aria-label="Import from Asana" onClick={e => e.stopPropagation()} style={{ maxWidth: 700 }}>
        <div className="modal-header"><h2>Import from Asana</h2><button className="btn-icon" onClick={onClose} disabled={busy} aria-label="Close"><X size={16} /></button></div>
        {result ? (
          <>
            <p style={{ fontSize: 14, color: 'var(--text)' }}>Brought in {result.tasks} tasks and {result.subs} subtasks. {result.report.copy}.</p>
            {(result.failed > 0 || !result.logged) && <p role="alert" style={{ color: 'var(--danger)', fontSize: 13 }}>{result.failed > 0 && `Subtasks for ${result.failed} existing tasks didn't save. Import the same file again to finish them. `}{!result.logged && "The report couldn't be saved here, so download it now."}</p>}
            <div className="flex gap-2" style={{ marginTop: 14 }}><button className="btn btn-business" onClick={download}>Download the report</button><button className="btn btn-ghost" onClick={onClose}>Done</button></div>
          </>
        ) : <>
          <p style={{ fontSize: 13, marginBottom: 12 }}>In Asana, open the project, click the arrow by its name, then Export, then CSV. Nothing is saved until you've checked it here. Comments aren't in Asana's export.</p>
          <div className="business-fields">
            <div className="form-group"><label htmlFor="im-area">Bring it into</label><select id="im-area" value={areaId} onChange={e => { setAreaId(e.target.value); setOff([]) }}>{areas.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
            <div className="form-group"><label htmlFor="im-file">CSV file</label><input id="im-file" type="file" accept=".csv,text/csv" onChange={async e => { const f = e.target.files?.[0]; if (!f) return; setOff([]); setError(''); if (f.size > 5e6) { setError('That file is over 5 MB.'); return } setFile({ name: f.name, text: await f.text() }) }} /></div>
          </div>
          {plan?.error && <p role="alert" style={{ color: 'var(--danger)', fontSize: 13 }}>{plan.error}</p>}
          {rows.length > 0 && <>
            <div className="flex gap-1 wrap mb-3" role="group" aria-label="Show">
              <button className={`btn btn-xs ${!show ? 'btn-business' : 'btn-ghost'}`} aria-pressed={!show} onClick={() => setShow('')}>All {rows.length}</button>
              {Object.keys(LABEL).filter(count).map(a => <button key={a} className={`btn btn-xs ${show === a ? 'btn-business' : 'btn-ghost'}`} aria-pressed={show === a} onClick={() => setShow(a)}>{LABEL[a]} {count(a)}</button>)}
            </div>
            <div style={{ maxHeight: 320, overflow: 'auto', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '0 12px' }}>
              {rows.filter(r => !show || r.action === show).map(r => {
                const can = ['new', 'subtask'].includes(r.action)
                return (
                  <label key={r.n} className="flex items-start gap-2" style={{ padding: '8px 0', borderBottom: '1px solid var(--border)', fontSize: 13, opacity: can ? 1 : 0.65 }}>
                    <input type="checkbox" disabled={!can} checked={coming.includes(r)} onChange={() => setOff(o => (o.includes(r.n) ? o.filter(x => x !== r.n) : [...o, r.n]))} aria-label={r.action === 'blocked' ? 'Hidden row' : r.title} style={{ marginTop: 3 }} />
                    <span style={{ flex: 1, minWidth: 0, color: 'var(--text)' }}>{r.action === 'blocked' ? 'Hidden: looks like login details' : r.title}<small style={{ display: 'block', color: 'var(--text-3)' }}>{[r.section, r.done && 'finished', r.due && `due ${r.due}`, r.who && !r.owner && `${r.who} isn't in this space, so no owner`].filter(Boolean).join(' · ')}</small></span>
                    <small style={{ flexShrink: 0, maxWidth: 170, textAlign: 'right' }}>{LABEL[r.action]}{r.reason && r.action !== 'match' && r.action !== 'blocked' && `: ${r.reason}`}</small>
                  </label>
                )
              })}
            </div>
            <div className="flex items-center gap-2 wrap" style={{ marginTop: 14 }}>
              <button className="btn btn-business" disabled={busy || !coming.length} onClick={bring}>{busy ? 'Bringing in…' : `Bring in ${coming.length}`}</button>
              <button className="btn btn-ghost" onClick={download}>Download this as a report</button>
            </div>
          </>}
          {error && <p role="alert" style={{ color: 'var(--danger)', fontSize: 13, marginTop: 10 }}>{error}</p>}
        </>}
      </div>
    </div>, document.body)
}
