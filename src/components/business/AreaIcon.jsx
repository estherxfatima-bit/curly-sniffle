import { useEffect, useState } from 'react'
import { Briefcase, Clapperboard, Gem, Home, Smartphone, Sparkles, Store, Wallet } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { areaStyle } from '../../lib/business'

// Photos live in the private bucket, so each needs a short-lived link.
const HOUR = 3600
const links = new Map()
function linkTo(path) {
  const held = links.get(path)
  if (held && held.until > Date.now()) return held.url
  const url = supabase.storage.from('business-files').createSignedUrl(path, HOUR).then(({ data }) => data?.signedUrl || null)
  links.set(path, { url, until: Date.now() + (HOUR - 300) * 1000 })
  return url
}

const PICTURES = [
  [/clean|laundry/i, Sparkles], [/airbnb|flat|property|letting|house|stay/i, Home], [/money|admin|financ|account/i, Wallet],
  [/beauty|nail|lash|hair|skin/i, Gem], [/creative|film|direct|video|photo/i, Clapperboard], [/tiktok|instagram|muse|social|content/i, Smartphone], [/shop|store/i, Store],
]

// A business at a glance: its own photo, or its colour with a picture that suits its name.
export default function AreaIcon({ area, size = 36 }) {
  const [photo, setPhoto] = useState({ path: null, url: null })
  useEffect(() => {
    if (!area.cover) return
    let live = true
    linkTo(area.cover).then(url => { if (live) setPhoto({ path: area.cover, url }) })
    return () => { live = false }
  }, [area.cover])
  const url = area.cover && photo.path === area.cover ? photo.url : null
  const Picture = PICTURES.find(([words]) => words.test(area.name))?.[1] || Briefcase
  return (
    <span className="business-icon" style={{ width: size, height: size, borderRadius: size * 0.25, background: areaStyle(area).swatch }}>
      {url ? <img src={url} alt="" /> : <Picture size={Math.round(size * 0.5)} strokeWidth={2} aria-hidden="true" />}
    </span>
  )
}
