import { useEffect, useState } from 'react'

const entry = html => html.match(/\/assets\/index-[\w-]+\.js/)?.[0]
// An app left open keeps running the version it started with. When you come
// back to it, this checks for a newer one and offers it. It never reloads by itself,
// so nothing you're typing is lost.
export default function NewVersion() {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const mine = entry([...document.scripts].map(s => s.src).join(' '))
    if (!mine) return
    let last = 0
    const look = () => {
      if (document.hidden || Date.now() - last < 60000) return
      last = Date.now()
      fetch('/index.html', { cache: 'no-store' }).then(r => (r.ok ? r.text() : '')).then(t => { const now = entry(t); if (now && now !== mine) setReady(true) }).catch(() => {})
    }
    look(); document.addEventListener('visibilitychange', look); window.addEventListener('focus', look)
    const every = setInterval(look, 10 * 60000)
    return () => { document.removeEventListener('visibilitychange', look); window.removeEventListener('focus', look); clearInterval(every) }
  }, [])
  return ready ? <div className="new-version" role="status"><span>Life OS has been updated.</span><button type="button" className="btn btn-career" onClick={() => window.location.reload()}>Refresh</button><button type="button" onClick={() => setReady(false)}>Later</button></div> : null
}
