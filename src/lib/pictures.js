import { supabase } from './supabase'

const BUCKET = 'dashboard-images'

// A picture that came back as text, as a file.
export const toFile = ({ type, data }) => { const raw = atob(data), bytes = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i); return new File([bytes], 'picture', { type }) }

// Makes the picture a sensible size, uploads it, and says where it is.
export async function uploadPicture(userId, file, folder, max = 1800, bucket = BUCKET) {
  const src = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = src
    try { await img.decode() } catch { throw new Error(`${file.name} can't be opened as a picture. Try a JPG or PNG.`) }
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(img.naturalWidth * k)
    canvas.height = Math.round(img.naturalHeight * k)
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise(done => canvas.toBlob(done, 'image/webp', .85))
    const ext = blob.type === 'image/webp' ? 'webp' : 'png'
    const path = `${userId}/${folder}/${crypto.randomUUID()}.${ext}`
    const { error } = await supabase.storage.from(bucket).upload(path, blob, { contentType: blob.type })
    if (error) throw new Error(`${file.name} didn't upload. Check your connection and try again.`)
    return { path, url: supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl }
  } finally { URL.revokeObjectURL(src) }
}
