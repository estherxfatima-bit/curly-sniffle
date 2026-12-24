// /api/business-sync — reads a linked Google Sheet and saves a summary of it.
// POST { source_id }   Header: Authorization: Bearer <supabase access token>
// Reads with the caller's own Google sign-in, so they need access to the sheet.
// A failed read keeps the last good summary and records what went wrong.
import { createClient } from '@supabase/supabase-js'
import { getAccessToken } from './_lib/googleCalendar.js'
import { summariseSheet } from './_lib/sheetSummary.js'

const supabase = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
const API = 'https://sheets.googleapis.com/v4/spreadsheets'
const MAX_TABS = 15

const PROBLEMS = {
  connect: 'Google Sheets access is not turned on for your account yet.',
  forbidden: "Your Google account can't open this sheet. Ask its owner to share it with you.",
  missing: "Google can't find this sheet. It may have been deleted or moved.",
  busy: "Google didn't answer. Try again in a minute.",
}

async function readSheet(accessToken, sheetId) {
  const get = async path => {
    const res = await fetch(`${API}/${encodeURIComponent(sheetId)}${path}`, { headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(20000) })
    const data = await res.json().catch(() => ({}))
    if (res.ok) return data
    const reason = JSON.stringify(data.error?.details || '') + (data.error?.message || '')
    console.error('[business-sync] Google said', res.status, data.error?.message)
    if (res.status === 401 || /SCOPE|insufficient/i.test(reason)) throw { code: 'connect' }
    if (/SERVICE_DISABLED|has not been used/i.test(reason)) throw { code: 'setup' }
    throw { code: res.status === 404 ? 'missing' : res.status === 403 ? 'forbidden' : 'busy' }
  }
  const meta = await get('?fields=properties.title,sheets.properties(title,sheetType,hidden)')
  const names = (meta.sheets || []).map(s => s.properties).filter(p => p.sheetType === 'GRID' && !p.hidden).map(p => p.title).slice(0, MAX_TABS)
  const query = names.map(n => `ranges=${encodeURIComponent(`'${n.replace(/'/g, "''")}'!A1:Z1500`)}`).join('&')
  const data = names.length ? await get(`/values:batchGet?${query}`) : { valueRanges: [] }
  return summariseSheet(meta.properties?.title || '', names.map((name, i) => ({ name, values: data.valueRanges[i]?.values })))
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' })
  const token = (req.headers.authorization || '').replace(/^Bearer /, '')
  const { data: userData } = token ? await supabase.auth.getUser(token) : { data: null }
  const user = userData?.user
  if (!user) return res.status(401).json({ error: 'Sign in again.' })

  const { data: source } = await supabase.from('business_sources').select('id, space_id, sheet_id').eq('id', String(req.body?.source_id || '')).maybeSingle()
  const { data: member } = source
    ? await supabase.from('business_members').select('user_id').eq('space_id', source.space_id).eq('user_id', user.id).maybeSingle()
    : { data: null }
  if (!member) return res.status(404).json({ error: 'That sheet is not linked to a space you are in.' }) // same answer whether or not it exists

  const now = new Date().toISOString()
  const save = values => supabase.from('business_sources').update({ last_attempt_at: now, ...values }).eq('id', source.id).select().single()
  try {
    const { accessToken, error } = await getAccessToken(user.id)
    if (error) throw { code: 'connect' }
    const summary = await readSheet(accessToken, source.sheet_id)
    const { data, error: err } = await save({ summary, last_synced_at: now, last_error: null })
    if (err) throw err
    return res.status(200).json({ source: data })
  } catch (e) {
    const message = e?.code === 'setup' ? 'The Google Sheets API needs switching on in the Google Cloud project.' : PROBLEMS[e?.code] || PROBLEMS.busy
    if (!PROBLEMS[e?.code]) console.error('[business-sync]', e?.message || e)
    // One person not being connected isn't a problem with the sheet itself.
    if (e?.code !== 'connect') await save({ last_error: message })
    return res.status(502).json({ error: message, needs_google: e?.code === 'connect' })
  }
}
