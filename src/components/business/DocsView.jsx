import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ExternalLink, FileText, Link2, Maximize2, Pencil, Plus } from 'lucide-react'
import SourcePanel from './SourcePanel'
import { areaStyle, googleEmbed } from '../../lib/business'

const sheetId = url => url?.match(/^https:\/\/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/([\w-]{20,})/)?.[1]

// Every saved link in one place. Google files open here; anything else opens in a new tab.
export default function DocsView({ base, links, areas, projects, sources, openId, onAdd, onEdit, onLink, onUnlink, onChanged }) {
  const navigate = useNavigate()
  const sourceOf = l => sources.find(s => s.sheet_id === sheetId(l.url))
  const open = links.find(l => l.id === openId && googleEmbed(l.url)) || null

  return (
    <div className="mb-5" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 16 }}>
      <section className="card" aria-label="Docs and links">
        <div className="flex items-center justify-between mb-3">
          <h3>Docs and links</h3>
          <button className="btn btn-sm btn-business" onClick={onAdd}><Plus size={13} /> Add a doc</button>
        </div>
        {links.length === 0 && <p style={{ fontSize: 13, fontStyle: 'italic' }}>Paste a Google Sheet, Doc or Drive link and it opens right here.</p>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 230px), 1fr))', gap: 10 }}>
          {links.map(l => {
            const area = areas.find(a => a.id === l.area_id), { color, tint } = areaStyle(area)
            const project = projects.find(p => p.id === l.project_id)
            const isOpen = l.id === open?.id
            const inside = (
              <>
                {googleEmbed(l.url) ? <FileText size={15} color={color} style={{ flexShrink: 0 }} /> : <Link2 size={15} color={color} style={{ flexShrink: 0 }} />}
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 13, fontWeight: 600, color: 'var(--text)' }}>{l.title} {!googleEmbed(l.url) && <ExternalLink size={10} style={{ display: 'inline' }} />}</span>
                  <span style={{ fontSize: 11, color: 'var(--text-3)' }}>{project ? project.name : googleEmbed(l.url) ? 'Opens here' : 'Opens in a new tab'}</span>
                </span>
              </>
            )
            const box = { flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 10, padding: '10px 0 10px 12px', background: 'none', textAlign: 'left', textDecoration: 'none' }
            return (
              <div key={l.id} className="flex items-center" style={{ border: `1px solid ${isOpen ? color : 'var(--border)'}`, background: isOpen ? tint : 'none', borderRadius: 'var(--radius)' }}>
                {googleEmbed(l.url)
                  ? <button style={box} aria-pressed={isOpen} onClick={() => navigate(isOpen ? base : `${base}?id=${l.id}`, { replace: true })}>{inside}</button>
                  : <a style={box} href={l.url} target="_blank" rel="noreferrer">{inside}</a>}
                <button className="btn-icon" onClick={() => onEdit(l)} aria-label={`Edit ${l.title}`}><Pencil size={12} /></button>
              </div>
            )
          })}
        </div>
      </section>
      {open && (sourceOf(open)
        ? <SourcePanel source={sourceOf(open)} onChanged={onChanged} />
        : sheetId(open.url) && <section className="card card-sm flex items-center gap-3 wrap"><p style={{ flex: 1, minWidth: 220, fontSize: 13 }}>Is this a tracker? Life OS can read a short summary from it, so you only ever update the sheet.</p><button className="btn btn-sm btn-business" onClick={() => onLink(open, sheetId(open.url))}>Read a summary</button></section>)}
      {open && sourceOf(open) && <button className="btn btn-xs btn-ghost" style={{ justifySelf: 'start' }} onClick={() => onUnlink(sourceOf(open))}>Stop reading this sheet</button>}
      {open && <Viewer key={open.id} link={open} />}
    </div>
  )
}

function Viewer({ link }) {
  const frame = useRef(null)
  // Phones mostly block Google's sign-in inside another site, so send them to the Google app first.
  const [show, setShow] = useState(() => window.innerWidth > 768)
  return (
    <section className="card" aria-label={link.title} style={{ padding: 14 }}>
      <div className="flex items-center gap-2 wrap mb-3">
        <h3 style={{ marginRight: 'auto' }}>{link.title}</h3>
        {show && document.fullscreenEnabled && <button className="btn btn-sm btn-ghost" onClick={() => frame.current?.requestFullscreen()}><Maximize2 size={13} /> Full screen</button>}
        <a className={`btn btn-sm ${show ? 'btn-ghost' : 'btn-business'}`} href={link.url} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}><ExternalLink size={13} /> Open in Google</a>
        {!show && <button className="btn btn-sm btn-ghost" onClick={() => setShow(true)}>Try it here</button>}
      </div>
      {show && <>
        <iframe ref={frame} src={googleEmbed(link.url)} title={link.title} allow="fullscreen; clipboard-write" referrerPolicy="strict-origin-when-cross-origin"
          style={{ width: '100%', height: 'max(480px, calc(100vh - 230px))', border: '1px solid var(--border)', borderRadius: 'var(--radius)', background: '#fff' }} />
        <p style={{ fontSize: 12, marginTop: 8 }}>Blank, or asking you to sign in? Your browser is blocking Google inside other sites. Use Open in Google, or try Chrome.</p>
      </>}
    </section>
  )
}
