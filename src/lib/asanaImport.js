// Reads an Asana project export (Project menu, Export, CSV) and works out what
// would happen to every row before anything is saved.
const SECRET = /\b(log ?in|password|passcode|credential|api key|secret|pin code|2fa|username)s?\b/i
const TAG_PRIORITY = /\[(urgent|high|medium|low)\]/i

// Quoted fields can hold commas, quotes and new lines.
export function parseCsv(text) {
  const rows = []
  let row = [], cell = '', quoted = false
  const s = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i++ } else if (c === '"') quoted = false
      else cell += c
    } else if (c === '"') quoted = true
    else if (c === ',') { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = '' }
    else cell += c
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  return rows.filter(r => r.some(v => v.trim()))
}

export const plain = t => t.toLowerCase().replace(/\[[^\]]*\]/g, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const date = v => { const m = (v || '').trim().match(/^(\d{4}-\d{2}-\d{2})/); return m ? m[1] : null }

export function planImport(text, { items, areaId, members }) {
  const [head, ...body] = parseCsv(text)
  const at = name => head?.findIndex(h => h.trim().toLowerCase() === name) ?? -1
  const col = { id: at('task id'), name: at('name'), section: at('section/column'), who: at('assignee'), email: at('assignee email'), start: at('start date'), due: at('due date'), tags: at('tags'), notes: at('notes'), parent: at('parent task'), completed: at('completed at') }
  if (col.name < 0) return { error: "This doesn't look like an Asana export. It needs a Name column." }
  const get = (r, k) => (col[k] >= 0 ? (r[col[k]] || '').trim() : '')
  const existing = items.filter(i => i.kind === 'task' && i.area_id === areaId)
  const seen = new Map()
  const rows = body.map((r, n) => {
    const raw = get(r, 'name'), id = get(r, 'id'), section = get(r, 'section'), parent = get(r, 'parent'), who = get(r, 'who')
    const title = raw.replace(/\[[^\]]*\]/g, ' ').replace(/^[\p{Extended_Pictographic}\uFE0F\s]+/u, '').replace(/\s+/g, ' ').trim() || raw
    const tags = [...raw.matchAll(/\[([^\]]+)\]/g)].map(m => m[1].trim()).filter(t => !TAG_PRIORITY.test(`[${t}]`))
    const owner = members.find(m => who && plain(who).split(' ')[0] === plain(m.display_name).split(' ')[0])
    const base = {
      n, raw, title, section, parent, done: !!get(r, 'completed'), doneAt: date(get(r, 'completed')), due: date(get(r, 'due')), start: date(get(r, 'start')),
      notes: get(r, 'notes'), ref: id ? `asana:${id}` : null, owner: owner?.user_id || null, who, priority: raw.match(TAG_PRIORITY)?.[1].toLowerCase() || null,
      labels: [...new Set([...tags, ...get(r, 'tags').split(',').map(t => t.trim()).filter(Boolean)])],
    }
    const out = (action, reason) => ({ ...base, action, reason })
    if (!raw) return out('skip', 'No name')
    if ([raw, section, parent].some(v => SECRET.test(v)) || SECRET.test(base.notes)) return { ...out('blocked', 'Looks like login details'), notes: '' }
    const key = `${plain(title)}|${plain(parent)}`
    if (seen.has(key) && plain(title)) return out('skip', 'Twice in the file')
    seen.set(key, n)
    const match = existing.find(i => base.ref && i.external_ref === base.ref) || (!parent && existing.find(i => plain(i.title) === plain(title)))
    if (match) return { ...out('match', 'Already here'), item: match }
    return out(parent ? 'subtask' : 'new', '')
  })
  // Subtasks go inside their parent, unless the parent isn't coming in.
  for (const s of rows.filter(r => r.action === 'subtask')) {
    const p = rows.find(r => ['new', 'match'].includes(r.action) && plain(r.title) === plain(s.parent)) || null
    const here = p ? p.item : existing.find(i => plain(i.title) === plain(s.parent))
    if (here && (here.subtasks || []).some(x => plain(x.text) === plain(s.title))) { s.action = 'match'; s.reason = 'Already a subtask here' }
    else if (p || here) { s.under = p; s.item = here; s.reason = `Subtask of ${(p || { title: here.title }).title}` }
    else { s.action = 'skip'; s.reason = 'Its parent task is not being brought in' }
  }
  return { rows }
}

export const subtaskOf = r => ({ id: crypto.randomUUID(), text: r.title, complete: r.done })
