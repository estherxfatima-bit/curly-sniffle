// Opens a recipe link someone pasted and brings back its words and picture.
// It only ever visits public https addresses: the address is checked at the
// moment of connecting, on every hop, so a link can't be used to reach inside.
import https from 'node:https'
import dns from 'node:dns'
import net from 'node:net'
import { Buffer } from 'node:buffer'

const blocked = new net.BlockList()
for (const [ip, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]]) blocked.addSubnet(ip, bits, 'ipv4')
// Of IPv6, only ordinary public addresses are allowed, and none that wrap an IPv4 one.
const global6 = new net.BlockList()
global6.addSubnet('2000::', 3, 'ipv6')
const wrapped6 = new net.BlockList()
for (const [ip, bits] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]]) wrapped6.addSubnet(ip, bits, 'ipv6')
export const isPublic = (ip, family) => (Number(family) === 6 ? global6.check(ip, 'ipv6') && !wrapped6.check(ip, 'ipv6') : !blocked.check(ip, 'ipv4'))

function lookup(host, options, done) {
  dns.lookup(host, { all: true }, (err, list) => {
    if (err) return done(err)
    if (!list.length || list.some(a => !isPublic(a.address, a.family))) return done(new Error('not a public address'))
    if (options.all) done(null, list); else done(null, list[0].address, list[0].family)
  })
}

export function checkLink(link) {
  let url
  try { url = new URL(/^[a-z]+:\/\//i.test(link) ? link : `https://${link}`) } catch { return null }
  if (url.protocol === 'http:') url.protocol = 'https:'
  if (url.protocol !== 'https:' || url.username || url.password || url.port || net.isIP(url.hostname.replace(/^\[|\]$/g, '')) || !url.hostname.includes('.')) return null
  return url
}

function get(link, { max, accept, hops = 4 }) {
  return new Promise((resolve, reject) => {
    const url = checkLink(link)
    if (!url) return reject(new Error('bad link'))
    const req = https.get(url, { lookup, timeout: 8000, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; LifeOS recipe card)', Accept: accept, 'Accept-Encoding': 'identity' } }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume()
        return hops ? resolve(get(new URL(res.headers.location, url).href, { max, accept, hops: hops - 1 })) : reject(new Error('too many hops'))
      }
      if (res.statusCode !== 200) { res.resume(); return reject(new Error(`answered ${res.statusCode}`)) }
      const parts = []; let size = 0
      res.on('data', d => { size += d.length; if (size > max) { req.destroy(new Error('too big')) } else parts.push(d) })
      res.on('end', () => resolve({ url: url.href, type: (res.headers['content-type'] || '').split(';')[0].trim().toLowerCase(), body: Buffer.concat(parts) }))
      res.on('error', reject)
    })
    const whole = setTimeout(() => req.destroy(new Error('too slow')), 12000)
    req.on('timeout', () => req.destroy(new Error('too slow'))); req.on('error', reject); req.on('close', () => clearTimeout(whole))
  })
}

async function picture(link) {
  if (!link) return null
  try {
    const { type, body } = await get(link, { max: 2.6e6, accept: 'image/*' })
    return ['image/jpeg', 'image/png', 'image/webp'].includes(type) ? { type, data: body.toString('base64') } : null
  } catch { return null }
}

const plain = s => String(s ?? '').replace(/<\/?(b|i|em|strong|span|a)\b[^>]*>/gi, '').replace(/<[^>]*>/g, ' ').replace(/&#(x?)([0-9a-f]+);/gi, (_, x, n) => { const c = parseInt(n, x ? 16 : 10); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : '' }).replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
const first = v => (Array.isArray(v) ? v[0] : v)
const time = t => { const m = String(first(t) || '').match(/^P(?:\d+D)?T(?:(\d+)H)?(?:(\d+)M)?/); return m ? Number(m[1] || 0) * 60 + Number(m[2] || 0) || null : null }
const steps = v => (typeof v === 'string' ? plain(v.replace(/<\/(p|li)>|<br\s*\/?>/gi, '\n').split('\n').join(' ')).split(/(?<=\.)\s+(?=[A-Z])/) : (Array.isArray(v) ? v : [v]).flatMap(s => (typeof s === 'string' ? [plain(s)] : s?.itemListElement ? steps(s.itemListElement) : [plain(s?.text || s?.name)]))).filter(Boolean)
const find = x => { // the Recipe can be on its own, in a list, or inside @graph
  if (Array.isArray(x)) { for (const y of x) { const r = find(y); if (r) return r } return null }
  if (!x || typeof x !== 'object') return null
  return [].concat(x['@type'] || []).includes('Recipe') ? x : find(x['@graph'])
}
export function readPage(html) {
  let r = null
  for (const [, json] of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) { try { r = find(JSON.parse(json.trim())) } catch { /* not every site writes it properly */ } if (r) break }
  const tag = name => (html.match(/<meta\b[^>]*>/gi) || []).find(t => new RegExp(`(property|name)=["']${name}["']`, 'i').test(t))
  const meta = name => plain(tag(name)?.match(/content=(["'])([\s\S]*?)\1/i)?.[2])
  const image = first(r?.image)
  const base = { name: plain(r?.name) || meta('og:title') || plain(html.match(/<title[^>]*>([^<]*)/i)?.[1]), image: (typeof image === 'string' ? image : image?.url && first(image.url)) || meta('og:image') || null }
  if (r?.recipeIngredient?.length) return { ...base, ingredients: [].concat(r.recipeIngredient).map(plain).filter(Boolean).slice(0, 60), steps: steps(r.recipeInstructions || []).slice(0, 40), minutes: time(r.totalTime) || (time(r.prepTime) || 0) + (time(r.cookTime) || 0) || null, serves: Number(String(first(r.recipeYield) ?? '').match(/\d+/)?.[0]) || null }
  const body = plain(html.replace(/<(script|style|nav|header|footer|svg|noscript)[\s\S]*?<\/\1>/gi, ' '))
  return { ...base, text: [meta('og:description'), body].filter(Boolean).join('\n').slice(0, 9000) }
}

export async function readLink(link) {
  const url = checkLink(link)
  if (!url) return { error: "That doesn't look like a link. Copy it again, or type the name." }
  try {
    if (/(^|\.)tiktok\.com$/.test(url.hostname)) {
      const { body } = await get(`https://www.tiktok.com/oembed?url=${encodeURIComponent(url.href)}`, { max: 2e5, accept: 'application/json' })
      const t = JSON.parse(body.toString())
      return { text: plain(t.title), by: plain(t.author_name), source_url: /\/video\/\d+/.test(url.pathname) || !/^\d+$/.test(t.embed_product_id || '') ? url.href : `https://www.tiktok.com/@_/video/${t.embed_product_id}`, picture: await picture(t.thumbnail_url) } // the short links phones share say which video they mean
    }
    const { url: at, body } = await get(url.href, { max: 3e6, accept: 'text/html' }), page = readPage(body.toString())
    let img = null
    try { img = page.image && new URL(page.image, at).href } catch { /* a broken picture address */ }
    return { ...page, image: undefined, source_url: url.href, picture: await picture(img) }
  } catch (e) {
    console.error('[read link]', url.hostname, e.message)
    return { error: `${url.hostname.replace(/^www\./, '')} wouldn't open for us. Add a screenshot of it instead, or type the name.` }
  }
}

// What a file really is, whatever the site calls it.
export function pictureType(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png'
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp'
  if (/^ftypavi[fs]/.test(b.toString('latin1', 4, 12))) return 'image/avif'
  return b.toString('latin1', 0, 4) === 'GIF8' ? 'image/gif' : null
}
const BIG = 3.2e6 // what fits in one answer
// The picture at a link: the picture itself, or the main one on a page such as a pin.
export async function readPicture(link) {
  let url = checkLink(link)
  const inside = url && /(^|\.)google\.[a-z.]+$/.test(url.hostname) && url.searchParams.get('imgurl') // Google Images keeps the real address in here
  if (inside) url = checkLink(inside)
  if (!url) return { error: 'That doesn’t look like a link. Copy the picture’s address and try again.' }
  try {
    let got = await get(url.href, { max: BIG, accept: 'image/webp,image/jpeg,image/png,text/html;q=0.8' }), type = pictureType(got.body)
    if (!type && /html/.test(got.type)) {
      if (/(^|\.)google\.[a-z.]+$/.test(new URL(got.url).hostname)) return { error: 'That’s a Google search page. Open the picture, press and hold or right-click it, and copy the image address.' }
      const { image } = readPage(got.body.toString())
      if (!image) return { error: 'There’s no picture at that link. Press and hold or right-click the picture, and copy the image address.' }
      got = await get(new URL(image, got.url).href, { max: BIG, accept: 'image/webp,image/jpeg,image/png' }); type = pictureType(got.body)
    }
    return type ? { picture: { type, data: got.body.toString('base64') } } : { error: 'That link isn’t a picture. Copy the image address, or save the picture and add it as a photo.' }
  } catch (e) {
    console.error('[read picture]', url.hostname, e.message)
    return { error: e.message === 'too big' ? 'That picture is too big to fetch. Save it and add it as a photo.' : `${url.hostname.replace(/^www\./, '')} won’t share that picture. Save it or screenshot it, then add it as a photo.` }
  }
}

// A full recipe name is too particular to find anything, so the search gets
// simpler until there's enough to pick from.
export function searches(words) {
  const dull = /^(and|with|the|a|in|on|of|style|one|pot|slow|cooker|high|fibre|low|easy|quick|my|best|homemade|hot|honey|sriracha|crispy|bowls?|plate|bites|boats?)$/, all = words.toLowerCase().replace(/[^\p{L}\s]/gu, ' ').split(/\s+/).filter(Boolean), main = all.filter(w => !dull.test(w))
  return [...new Set([all.join(' '), main.join(' '), main.slice(-3).join(' '), main.slice(-2).join(' '), main.slice(0, 2).join(' '), main.length && `${main.at(-1)} dish`].filter(Boolean))]
}
// A few free pictures to pick from. Only ones that anyone can use without credit.
export async function findPictures(words) {
  const found = new Set()
  for (const q of searches(words)) {
    if (found.size >= 6) break
    try {
      const { body } = await get(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&license=cc0,pdm&category=photograph&page_size=8&format=json`, { max: 5e5, accept: 'application/json' })
      for (const r of JSON.parse(body.toString()).results || []) if (r.thumbnail || r.url) found.add(r.thumbnail || r.url)
    } catch (e) { console.error('[find pictures]', e.message); break }
  }
  return (await Promise.all([...found].slice(0, 8).map(picture))).filter(p => p && p.data.length < 7e5).slice(0, 4)
}
