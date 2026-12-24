// Who does which kind of work, set once per company on each person's card.
export const hasRoles = space => !!space && 'roles' in space
export const rolesOf = space => space?.roles || []

// Common kinds of work, and the words that give each one away in a task's title.
export const KINDS = {
  Admin: ['admin', 'paperwork', 'form', 'insurance', 'contract', 'register'],
  'Social media': ['social', 'instagram', 'tiktok', 'reel', 'post', 'content', 'caption'],
  Website: ['website', 'site', 'page', 'seo', 'domain'],
  Backend: ['backend', 'database', 'app', 'bug', 'login', 'automation'],
  Outreach: ['outreach', 'flyer', 'leaflet', 'letting agent', 'cold email', 'follow up'],
  Money: ['invoice', 'receipt', 'tax', 'payment', 'loan', 'vat', 'accounts'],
}

const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Which kind of work a title sounds like, from whole words. The longest match
// wins, so "social media post" beats "post".
export function guessRole(roles, title) {
  let best = null, length = 0
  for (const role of roles) {
    for (const w of [role.name.toLowerCase(), ...(KINDS[role.name] || [])]) {
      if (w.length > length && new RegExp(`(^|[^\\p{L}\\p{N}])${escape(w)}s?($|[^\\p{L}\\p{N}])`, 'iu').test(title || '')) { best = role; length = w.length }
    }
  }
  return best
}

export const roleOn = (roles, labels) => roles.find(r => (labels || []).includes(r.name)) || null

// What a task becomes when it's given a kind of work. A person someone chose
// themselves stays; one that came from the last kind is replaced.
export function withRole(task, role, roles) {
  const last = roleOn(roles, task.labels), names = roles.map(r => r.name)
  const free = !task.owner_id || task.owner_id === last?.owner_id
  return { labels: [...(role ? [role.name] : []), ...(task.labels || []).filter(l => !names.includes(l))], owner_id: (free ? role?.owner_id : task.owner_id) || '' }
}
