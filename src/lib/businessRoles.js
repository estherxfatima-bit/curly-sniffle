// Roles: a kind of work, who does it, and where those tasks go. Set per business.
export const hasRoles = area => !!area && 'roles' in area
export const rolesOf = area => area?.roles || []

export const SUGGESTED = {
  Admin: 'admin, paperwork, form, insurance, contract, register',
  'Social media': 'social, instagram, tiktok, reel, post, content, caption',
  Website: 'website, site, page, seo, domain',
  Backend: 'backend, database, app, bug, login, automation',
  Outreach: 'outreach, flyer, leaflet, letting agent, cold email, follow up',
  Money: 'invoice, receipt, tax, payment, loan, vat, accounts',
}

const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const wordsOf = role => [role.name, ...(role.words || '').split(',')].map(w => w.trim().toLowerCase()).filter(w => w.length > 1)

// Which role a task sounds like, from whole words in its title. The longest
// match wins, so "social media post" beats "post".
export function guessRole(area, title) {
  let best = null, length = 0
  for (const role of rolesOf(area)) {
    for (const w of wordsOf(role)) {
      if (w.length > length && new RegExp(`(^|[^\\p{L}\\p{N}])${escape(w)}s?($|[^\\p{L}\\p{N}])`, 'iu').test(title || '')) { best = role; length = w.length }
    }
  }
  return best
}

export const roleOn = (area, labels) => rolesOf(area).find(r => (labels || []).includes(r.name)) || null

// What a task becomes when it's given a role. An owner or section someone chose
// themselves stays; one that came from the last role is replaced.
export function withRole(task, role, area) {
  const last = roleOn(area, task.labels), names = rolesOf(area).map(r => r.name)
  const fill = key => (!task[key] || task[key] === last?.[key] ? role?.[key] || (task[key] === last?.[key] ? '' : task[key]) || '' : task[key])
  return { labels: [...(role ? [role.name] : []), ...(task.labels || []).filter(l => !names.includes(l))], owner_id: fill('owner_id'), section_id: fill('section_id') }
}
