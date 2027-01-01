import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { format, parseISO } from 'date-fns'
import { Paperclip, X, Send } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import useLockBodyScroll from '../../hooks/useLockBodyScroll'
import { mentioned, pieces, typing } from '../../lib/mentions'
import { PRIORITY_LABELS } from '../../lib/constants'

const BUCKET = 'business-files'
const MAX_MB = 10
const IMG_EXT = /\.(png|jpe?g|gif|webp|bmp|svg)$/i
const PDF_EXT = /\.pdf$/i

export function ItemComments({ item, members, onCommented }) {
  const { user } = useAuth()
  const [comments, setComments] = useState([])
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const box = useRef(null), others = members.filter(m => m.user_id !== user.id && m.display_name)
  const part = typing(text), offers = part === null ? [] : others.filter(m => m.display_name.toLowerCase().startsWith(part.toLowerCase()) && part.toLowerCase() !== m.display_name.toLowerCase())
  const pick = m => { setText(`${text.slice(0, text.length - part.length)}${m.display_name} `); box.current.focus() }

  useEffect(() => {
    let live = true
    supabase.from('business_comments').select('*').eq('item_id', item.id).order('created_at')
      .then(({ data }) => { if (live) setComments(data || []) })
    return () => { live = false }
  }, [item.id])

  async function send(e) {
    e.preventDefault()
    const body = text.trim()
    if (!body) return
    const { data, error: err } = await supabase.from('business_comments')
      .insert({ space_id: item.space_id, item_id: item.id, user_id: user.id, body }).select().single()
    if (err) { setError(`Couldn't send: ${err.message}`); return }
    setComments(prev => [...prev, data])
    setText('')
    setError('')
    onCommented(item, data, mentioned(body, others))
  }

  async function remove(id) {
    const { error: err } = await supabase.from('business_comments').delete().eq('id', id)
    if (!err) setComments(prev => prev.filter(c => c.id !== id))
  }

  return (
    <section aria-label="Comments">
      <h4 className="mb-2">Comments</h4>
      {comments.map(c => (
        <div key={c.id} className="flex items-start gap-2" style={{ padding: '6px 0' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ fontSize: 13, color: 'var(--text-2)' }}><strong style={{ color: 'var(--text-2)' }}>{members.find(m => m.user_id === c.user_id)?.display_name || 'Someone who left'}</strong> · {format(parseISO(c.created_at), 'd MMM, HH:mm')}</p>
            <p style={{ fontSize: 15, color: 'var(--text)', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{pieces(c.body, members).map((x, i) => (x.person ? <strong key={i} className="mention">{x.text}</strong> : x.text))}</p>
          </div>
          {c.user_id === user.id && <button className="btn-icon" aria-label="Delete comment" onClick={() => remove(c.id)}><X size={12} /></button>}
        </div>
      ))}
      {offers.length > 0 && <div className="section-menu" role="group" aria-label="Mention" style={{ margin: '8px 0 2px' }}>{offers.map(m => <button type="button" key={m.user_id} onClick={() => pick(m)}>@{m.display_name}</button>)}</div>}
      <form onSubmit={send} className="flex gap-2" style={{ marginTop: 6 }}>
        <input ref={box} value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if ((e.key === 'Enter' || e.key === 'Tab') && offers.length) { e.preventDefault(); pick(offers[0]) } }} placeholder={others.length ? 'Write a comment, or @ someone' : 'Write a comment'} aria-label="Write a comment" />
        <button type="submit" className="btn btn-business btn-sm" aria-label="Send comment"><Send size={13} /></button>
      </form>
      {error && <p role="alert" style={{ color: 'var(--danger)', fontSize: 12 }}>{error}</p>}
    </section>
  )
}

const FIELD_LABELS = { title: 'the title', owner_id: 'the owner', due_date: 'the due date', priority_level: 'the priority' }
const fmtVal = (field, v, members) => {
  if (v == null) return field === 'owner_id' ? 'no owner' : field === 'priority_level' ? 'no priority' : 'nothing'
  if (field === 'owner_id') return members.find(m => m.user_id === v)?.display_name || 'someone who left'
  if (field === 'due_date') return format(parseISO(v), 'd MMM')
  if (field === 'priority_level') return PRIORITY_LABELS[v] || v
  return v
}

function describe(entry, members) {
  const who = members.find(m => m.user_id === entry.user_id)?.display_name || 'Someone who left'
  if (entry.kind === 'created') return `${who} created this task`
  if (entry.kind === 'completed') return `${who} marked this complete`
  if (entry.kind === 'reopened') return `${who} reopened this`
  if (entry.kind === 'duplicated') return `${who} duplicated this from “${entry.detail.from}”`
  if (entry.kind === 'edited') {
    return `${who} changed ${entry.detail.changes.map(c => `${FIELD_LABELS[c.field] || c.field} to ${fmtVal(c.field, c.to, members)}`).join(', ')}`
  }
  return `${who} changed this`
}

// A plain history of the task: created, edited, completed, reopened, duplicated.
export function ItemActivity({ item, members }) {
  const [entries, setEntries] = useState([])

  useEffect(() => {
    let live = true
    supabase.from('business_activity').select('*').eq('item_id', item.id).order('created_at')
      .then(({ data }) => { if (live) setEntries(data || []) })
    return () => { live = false }
  }, [item.id])

  if (!entries.length) return null

  return (
    <section aria-label="Activity" className="mb-5">
      <h4 className="mb-2">Activity</h4>
      {entries.map(e => (
        <p key={e.id} style={{ fontSize: 12.5, color: 'var(--text-2)', padding: '3px 0' }}>
          {describe(e, members)} · {format(parseISO(e.created_at), 'd MMM, HH:mm')}
        </p>
      ))}
    </section>
  )
}

export function ItemFiles({ item }) {
  const [files, setFiles] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState(null) // { name, url, kind } while a lightbox is open
  const folder = `${item.space_id}/${item.id}`
  useLockBodyScroll(!!preview)

  useEffect(() => {
    let live = true
    supabase.storage.from(BUCKET).list(folder).then(({ data }) => { if (live) setFiles(data || []) })
    return () => { live = false }
  }, [folder])

  async function upload(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.size > MAX_MB * 1024 * 1024) { setError(`Files can be up to ${MAX_MB} MB.`); return }
    setBusy(true)
    const name = `${Date.now()}-${file.name.replace(/[^\w.-]+/g, '_')}`
    const { error: err } = await supabase.storage.from(BUCKET).upload(`${folder}/${name}`, file)
    setBusy(false)
    if (err) { setError(`Couldn't upload: ${err.message}`); return }
    setError('')
    setFiles(prev => [...prev, { name }])
  }

  // No pre-opened blank tab: that's the classic popup-blocker trap, and
  // silently blocked tabs look exactly like "nothing happened". The lightbox
  // always opens instead, with a real link the person clicks themselves.
  async function open(name) {
    const { data, error: err } = await supabase.storage.from(BUCKET).createSignedUrl(`${folder}/${name}`, 300)
    if (err) { setError(`Couldn't open that file: ${err.message}`); return }
    setError('')
    const kind = IMG_EXT.test(name) ? 'image' : PDF_EXT.test(name) ? 'pdf' : null
    setPreview({ name, url: data.signedUrl, kind })
  }

  async function remove(name) {
    if (!confirm('Delete this file?')) return
    const { error: err } = await supabase.storage.from(BUCKET).remove([`${folder}/${name}`])
    if (err) { setError("Couldn't delete that file."); return }
    setFiles(prev => prev.filter(f => f.name !== name))
  }

  return (
    <section aria-label="Files" className="mb-5">
      <div className="flex items-center justify-between">
        <h4>Files</h4>
        <label className="btn btn-xs btn-ghost" style={{ cursor: 'pointer' }}>
          <Paperclip size={11} /> {busy ? 'Uploading…' : 'Add file'}
          <input type="file" onChange={upload} disabled={busy} style={{ display: 'none' }} />
        </label>
      </div>
      {files.map(f => (
        <div key={f.name} className="flex items-center gap-2" style={{ fontSize: 13 }}>
          <button onClick={() => open(f.name)} style={{ flex: 1, minWidth: 0, background: 'none', color: 'var(--business)', textAlign: 'left', padding: '4px 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name.replace(/^\d+-/, '')}</button>
          <button className="btn-icon" aria-label="Delete file" onClick={() => remove(f.name)}><X size={12} /></button>
        </div>
      ))}
      {error && <p role="alert" style={{ color: 'var(--danger)', fontSize: 12 }}>{error}</p>}
      {preview && createPortal(
        <div className="modal-overlay" onClick={() => setPreview(null)}>
          <div className="file-preview" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-2">
              <p style={{ fontSize: 13, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{preview.name.replace(/^\d+-/, '')}</p>
              <div className="flex items-center gap-2">
                <a href={preview.url} target="_blank" rel="noreferrer" className="btn btn-xs btn-ghost">Open in new tab</a>
                <button className="btn-icon" aria-label="Close preview" onClick={() => setPreview(null)}><X size={14} /></button>
              </div>
            </div>
            {preview.kind === 'image'
              ? <img src={preview.url} alt={preview.name} style={{ maxWidth: '100%', maxHeight: '80vh', display: 'block', margin: '0 auto' }} />
              : preview.kind === 'pdf'
              ? <iframe src={preview.url} title={preview.name} style={{ width: '100%', height: '80vh', border: 0 }} />
              : <p style={{ fontSize: 13, color: 'var(--text-2)', textAlign: 'center', padding: '40px 0' }}>This file type can't be previewed here.<br /><a href={preview.url} target="_blank" rel="noreferrer" className="btn btn-sm btn-business" style={{ color: '#fff', marginTop: 12, display: 'inline-flex' }}>Open {preview.name.replace(/^\d+-/, '')}</a></p>}
          </div>
        </div>,
        document.body
      )}
    </section>
  )
}
