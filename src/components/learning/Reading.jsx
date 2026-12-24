import { useState } from 'react'
import { BookOpen, FileText, Globe, GraduationCap, Headphones, Play, Wrench } from 'lucide-react'
import { RESOURCE_TYPES, table, webLink, write } from '../../lib/learning'

const ICONS = { Course: GraduationCap, Book: BookOpen, Article: FileText, Video: Play, Podcast: Headphones, Tool: Wrench, Other: Globe }
const SITES = [[/youtube\.com|youtu\.be|vimeo\.com|netflix\.com|tiktok\.com/, 'Video'], [/spotify\.com|podcasts\.apple\.com/, 'Podcast'], [/goodreads\.com|waterstones\.com|bookshop\.org|amazon\./, 'Book'], [/udemy\.com|skillshare\.com|coursera\.org|domestika\.org|masterclass\.com/, 'Course']]

// One line in: a link or a name. The rest is worked out, and can be changed after.
function guess(text) {
  const url = /\s/.test(text) || !text.includes('.') ? null : webLink(text)
  if (!url) return { title: text, type: 'Book', url: null, platform: '' }
  const { hostname, pathname } = new URL(url), site = hostname.replace(/^www\./, '')
  let words = ''
  try { words = decodeURIComponent(pathname).split('/').map(p => p.replace(/\.\w+$/, '').replace(/[-_+]+/g, ' ').trim()).reduce((best, p) => p.split(' ').length > best.split(' ').length ? p : best, '') } catch { /* keep the site's name */ }
  const readable = /[a-z]{3}.* .*[a-z]{2}/i.test(words)
  return { title: readable ? words[0].toUpperCase() + words.slice(1) : site, type: SITES.find(([s]) => s.test(hostname))?.[1] || 'Article', url, platform: site }
}

export default function Reading({ track, items, onChange }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(null)
  const [form, setForm] = useState(null)
  const [problem, setProblem] = useState('')
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const shut = () => { setOpen(null); setForm(null); setProblem('') }
  function look(r) { if (open === r.id) return shut(); setOpen(r.id); setForm({ title: r.title, type: r.type, url: r.url || '', platform: r.platform || '', cost: r.cost ?? '', notes: r.notes || '' }); setProblem('') }

  async function add(e) {
    e.preventDefault()
    if (!text.trim() || busy) return
    setBusy(true)
    try { const r = await write(table('resources').insert({ track_id: track.id, ...guess(text.trim()) }).select().single()); onChange(l => [...l, r]); setText(''); setProblem('') } catch (err) { setProblem(err.message) }
    setBusy(false)
  }
  async function save(e) {
    e.preventDefault()
    if (!form.title.trim()) return
    if (form.url.trim() && !webLink(form.url)) return setProblem("That link doesn't look like a web address.")
    const patch = { ...form, title: form.title.trim(), url: webLink(form.url), cost: form.cost === '' ? null : Number(form.cost) }
    try { await write(table('resources').update(patch).eq('id', open)); onChange(l => l.map(r => r.id === open ? { ...r, ...patch } : r)); shut() } catch (err) { setProblem(err.message) }
  }
  async function remove() { try { await write(table('resources').delete().eq('id', open)); onChange(l => l.filter(r => r.id !== open)); shut() } catch (err) { setProblem(err.message) } }

  return (
    <section className="card learn-side">
      <h3>To read and watch</h3>
      <form className="learn-add" onSubmit={add}><input aria-label="Paste a link or type a name" value={text} onChange={e => setText(e.target.value)} placeholder="Paste a link or type a name" /><button className="btn btn-learn" disabled={!text.trim() || busy}>Add</button></form>
      {items.map(r => {
        const Icon = ICONS[r.type] || Globe, link = webLink(r.url)
        return (
          <div className="learn-resource" key={r.id}>
            <Icon size={18} aria-hidden="true" />
            <div>{link ? <a href={link} target="_blank" rel="noreferrer">{r.title}</a> : <b>{r.title}</b>}<small>{[r.type, r.platform, r.cost > 0 && `£${r.cost}`].filter(Boolean).join(', ')}</small>{r.notes && open !== r.id && <p>{r.notes}</p>}</div>
            <button className="learn-quiet" aria-expanded={open === r.id} onClick={() => look(r)}>{open === r.id ? 'Close' : 'Edit'}</button>
            {open === r.id && form && (
              <form onSubmit={save}>
                <label>Name<input value={form.title} onChange={e => set('title', e.target.value)} /></label>
                <label>Type<select value={form.type} onChange={e => set('type', e.target.value)}>{RESOURCE_TYPES.map(t => <option key={t}>{t}</option>)}</select></label>
                <label>Link<input value={form.url} onChange={e => set('url', e.target.value)} /></label>
                <label>Where<input value={form.platform} onChange={e => set('platform', e.target.value)} /></label>
                <label>Cost £<input type="number" min="0" step="0.01" value={form.cost} onChange={e => set('cost', e.target.value)} /></label>
                <label>Note<input value={form.notes} onChange={e => set('notes', e.target.value)} /></label>
                <div><button className="btn btn-sm btn-learn" disabled={!form.title.trim()}>Save</button><button type="button" className="danger" onClick={remove}>Delete</button></div>
              </form>
            )}
          </div>
        )
      })}
      {problem && <p className="look-problem" role="alert">{problem}</p>}
    </section>
  )
}
