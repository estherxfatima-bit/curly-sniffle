// Turns a tracker spreadsheet into a short summary for the Business section.
// It only reports what's in the sheet. A tab it can't read is listed as such,
// with what it would need, rather than guessed at.

const MAX_ROWS = 6
const clean = v => String(v ?? '').trim()
const NOT_STARTED = /^(not started|to do|draft ready|)$/i
const REPLIED = /^(replied|interested|active|quoted|visit booked|positive)$/i

function parseWeek(value) {
  const uk = clean(value).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (uk) return `${uk[3]}-${uk[2].padStart(2, '0')}-${uk[1].padStart(2, '0')}`
  return /^\d{4}-\d{2}-\d{2}$/.test(clean(value)) ? clean(value) : null
}
const toNumber = v => {
  const s = clean(v).replace(/[£,\s]/g, '')
  return s !== '' && Number.isFinite(Number(s)) ? Number(s) : null
}

export function summariseTab(name, values) {
  const rows = values || []
  const isWeekly = r => /^week (starting|of|commencing)$/i.test(clean(r?.[0]))
  const head = rows.slice(0, 10).findIndex(r => isWeekly(r) || (r || []).some(c => /^status$/i.test(clean(c))))
  if (head < 0) return { name, kind: 'unread', reason: 'No column headed "Status" or "Week starting"' }
  const header = rows[head].map(clean)
  const body = rows.slice(head + 1).filter(r => (r || []).some(c => clean(c)))

  if (isWeekly(header)) {
    const weeks = []
    let skipped = 0
    for (const r of body) {
      const week = parseWeek(r[0])
      if (!week) { skipped++; continue }
      const row = {}
      header.slice(1).forEach((h, i) => { const n = toNumber(r[i + 1]); if (h && n != null) row[h] = n })
      weeks.push({ week, values: row })
    }
    weeks.sort((a, b) => (a.week < b.week ? -1 : 1))
    return { name, kind: 'weekly', columns: header.slice(1).filter(Boolean), weeks: weeks.slice(-26), skipped }
  }

  const col = re => header.findIndex(h => re.test(h))
  const status = col(/^status$/i), date = col(/^date (contacted|dropped|sent)$/i), next = col(/^next (step|action)$/i)
  const owner = col(/^(owner|who|assigned to)$/i)
  const named = col(/^(item|name|agent|partner|business|platform|channel|spot|client|company)$/i)
  const title = named >= 0 ? named : header.findIndex((h, i) => i !== status && h && !/^priority$/i.test(h))
  const counts = {}
  let contacted = 0, replied = 0
  const attention = []
  for (const r of body) {
    const s = clean(r[status])
    counts[s || 'No status'] = (counts[s || 'No status'] || 0) + 1
    if (date >= 0 ? clean(r[date]) : !NOT_STARTED.test(s)) contacted++
    if (REPLIED.test(s)) {
      replied++
      if (attention.length < MAX_ROWS) attention.push({ name: clean(r[title]).slice(0, 80), status: s, next: next >= 0 ? clean(r[next]).slice(0, 160) : '', owner: owner >= 0 ? clean(r[owner]).slice(0, 40) : '' })
    }
  }
  const missing = [next < 0 && 'Next step', owner < 0 && 'Owner'].filter(Boolean)
  return { name, kind: 'list', total: body.length, counts, contacted, replied, attention, missing }
}

export function summariseSheet(title, tabs) {
  const out = tabs.map(t => summariseTab(t.name, t.values))
  const lists = out.filter(t => t.kind === 'list')
  return {
    title,
    tabs: out,
    totals: {
      rows: lists.reduce((n, t) => n + t.total, 0),
      contacted: lists.reduce((n, t) => n + t.contacted, 0),
      replied: lists.reduce((n, t) => n + t.replied, 0),
    },
  }
}
