import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { isPhoto, patternOf, patternUrl } from '../lib/folders'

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

// The picture on a business's folder, or null for its plain colour.
export function useFolderCover(area) {
  const path = isPhoto(area.cover) ? area.cover : null
  const [photo, setPhoto] = useState({ path: null, url: null })
  useEffect(() => {
    if (!path) return
    let live = true
    linkTo(path).then(url => { if (live) setPhoto({ path, url }) })
    return () => { live = false }
  }, [path])
  if (path) return photo.path === path ? photo.url : null
  return patternUrl(patternOf(area))
}
