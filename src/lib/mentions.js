// "@Fatima" in a comment. Only people in the same business can be mentioned.
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const pattern = people => new RegExp(`(^|[^\\p{L}\\p{N}_])(@(?:${[...people].sort((a, b) => b.display_name.length - a.display_name.length).map(p => esc(p.display_name)).join('|')}))(?![\\p{L}\\p{N}_])`, 'giu')
const named = people => people.filter(p => p.display_name)

export function mentioned(text, people) {
  const all = named(people)
  if (!all.length) return []
  const found = [...text.matchAll(pattern(all))].map(m => m[2].slice(1).toLowerCase())
  return all.filter(p => found.includes(p.display_name.toLowerCase())).map(p => p.user_id)
}
// The text in pieces, with the mentions marked.
export function pieces(text, people) {
  const all = named(people), out = []
  let at = 0
  if (all.length) for (const m of text.matchAll(pattern(all))) {
    const from = m.index + m[1].length
    out.push({ text: text.slice(at, from) }, { text: m[2], person: true })
    at = from + m[2].length
  }
  return [...out, { text: text.slice(at) }]
}
// What's being typed after an @, or null.
export const typing = text => text.match(/(?:^|\s)@([\p{L}\p{N}_ ]{0,30})$/u)?.[1] ?? null
