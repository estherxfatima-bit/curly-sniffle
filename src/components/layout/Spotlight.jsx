import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

const WAIT = 8000
// The phone alert you tapped, kept by sw.js until the app is ready to go there.
const KEPT = '/__alert-tapped', FRESH = 60 * 1000

async function takeTapped() {
  if (!('caches' in window)) return null
  const box = await caches.open('life-os-alerts'), hit = await box.match(KEPT)
  if (!hit) return null
  await box.delete(KEPT)
  const { url, at } = await hit.json()
  return Date.now() - at < FRESH && /^\/(?![/\\])/.test(url) ? url : null
}

// Takes you to the exact thing an alert was about: goes to its page, scrolls to
// it and outlines it for a moment.
export default function Spotlight() {
  const { pathname, search } = useLocation()
  const navigate = useNavigate()
  const [gone, setGone] = useState(false)
  const id = new URLSearchParams(search).get('find')

  // iPhones don't always tell an open app that an alert was tapped, so look a few times.
  useEffect(() => {
    let timers = []
    const look = () => takeTapped().then(url => url && navigate(url)).catch(() => {})
    const soon = () => {
      if (document.visibilityState !== 'visible') return
      timers.forEach(clearTimeout)
      timers = [0, 400, 1200, 3000].map(ms => setTimeout(look, ms))
    }
    const told = e => { if (e.data?.type === 'open') look() }
    soon()
    document.addEventListener('visibilitychange', soon)
    window.addEventListener('focus', soon)
    navigator.serviceWorker?.addEventListener('message', told)
    return () => { timers.forEach(clearTimeout); document.removeEventListener('visibilitychange', soon); window.removeEventListener('focus', soon); navigator.serviceWorker?.removeEventListener('message', told) }
  }, [navigate])

  useEffect(() => {
    if (!id) return
    const tidy = () => navigate(pathname, { replace: true })
    const started = Date.now()
    const timer = setInterval(() => {
      const el = [...document.querySelectorAll(`[data-find="${CSS.escape(id)}"]`)].find(e => e.getClientRects().length)
      if (el) {
        clearInterval(timer)
        el.scrollIntoView({ block: 'center' })
        el.classList.add('found')
        setTimeout(() => el.classList.remove('found'), 4000)
        tidy()
      } else if (Date.now() - started > WAIT) { clearInterval(timer); setGone(true); tidy() }
    }, 150)
    return () => clearInterval(timer)
  }, [id, pathname, navigate])

  useEffect(() => {
    if (!gone) return
    const t = setTimeout(() => setGone(false), 6000)
    return () => clearTimeout(t)
  }, [gone])
  return gone ? <p className="find-gone" role="status">That one isn't here any more. It may be finished, moved or deleted.</p> : null
}
