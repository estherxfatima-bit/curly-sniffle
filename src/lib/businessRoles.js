// Who does which kind of work, set separately in each business.
export const hasRoles = area => !!area && 'roles' in area
export const rolesOf = area => area?.roles || []

// Common kinds of work, and the words that give each one away in a task's title.
const KINDS = {
  Admin: ['admin', 'paperwork', 'form', 'register', 'organise'],
  'Social media': ['social', 'instagram', 'tiktok', 'reel', 'post', 'content', 'caption', 'before-and-after', 'before/after', 'marketing'],
  Website: ['website', 'site', 'page', 'seo', 'domain', 'google business profile'],
  'App and tech': ['app', 'backend', 'database', 'bug', 'automation', 'calendar'],
  Outreach: ['outreach', 'flyer', 'leaflet', 'walk-in', 'letting agent', 'email', 'follow up', 'lead magnet'],
  Clients: ['client', 'quote', 'deposit', 'referral', 'review'],
  Cleaning: ['clean', 'deep clean', 'laundry', 'linen'],
  'Cleaner team': ['cleaner', 'lead cleaner', 'cleaner team', 'hire', 'training'],
  Guests: ['guest', 'booking', 'check-in', 'check-out', 'aircover'],
  Listings: ['listing', 'photograph', 'housinganywhere', 'spotahome', 'nightly price'],
  Repairs: ['repair', 'maintenance', 'broken', 'fix', 'plumber', 'electrician'],
  Supplies: ['buy', 'supplies', 'kit', 'furniture', 'furnishing', 'utensil', 'van'],
  'Legal and insurance': ['insurance', 'contract', 'legal', 'legally', 'consent', 'notice', 'licence'],
  Money: ['invoice', 'receipt', 'tax', 'payment', 'paid', 'loan', 'vat', 'accounts', 'rent', 'bill', 'ct600'],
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

// The kinds to offer in one business: what's already set, then whatever its own
// tasks are about, most common first.
const OFFERED = 8
export function kindsFor(area, tasks) {
  const every = Object.keys(KINDS).map(name => ({ name })), counts = {}
  tasks.forEach(t => { const k = guessRole(every, t.title)?.name; if (k) counts[k] = (counts[k] || 0) + 1 })
  const common = every.map(k => k.name).sort((a, b) => (counts[b] || 0) - (counts[a] || 0))
  const set = rolesOf(area).map(r => r.name)
  return [...set, ...common.filter(k => !set.includes(k)).slice(0, Math.max(2, OFFERED - set.length))]
}
