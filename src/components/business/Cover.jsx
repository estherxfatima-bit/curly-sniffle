import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { areaStyle } from '../../lib/business'

// Cover photos live in the private bucket, so each needs a short-lived link.
const HOUR = 3600
const links = new Map()
function linkTo(path) {
  const held = links.get(path)
  if (held && held.until > Date.now()) return held.url
  const url = supabase.storage.from('business-files').createSignedUrl(path, HOUR).then(({ data }) => data?.signedUrl || null)
  links.set(path, { url, until: Date.now() + (HOUR - 300) * 1000 })
  return url
}

// A business's title card: its own photo, or a plain deep colour until it has one.
export default function Cover({ area, className = '', children }) {
  const [photo, setPhoto] = useState({ path: null, url: null })
  useEffect(() => {
    if (!area.cover) return
    let live = true
    linkTo(area.cover).then(url => { if (live) setPhoto({ path: area.cover, url }) })
    return () => { live = false }
  }, [area.cover])
  const url = area.cover && photo.path === area.cover ? photo.url : null
  return (
    <div className={`business-cover ${url ? 'photo' : ''} ${className}`} style={{ '--c': areaStyle(area).swatch }}>
      {url && <img src={url} alt="" />}
      <div>{children}</div>
    </div>
  )
}
