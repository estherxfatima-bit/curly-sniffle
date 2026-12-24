// Turns whatever someone pastes into a board (or profile) Pinterest can show.
const NOT_BOARDS = ['pin', 'search', 'ideas', 'settings', 'today', 'business', 'login', '_tools']

export function readBoard(text) {
  let url
  try { url = new URL(/^https?:/i.test(text.trim()) ? text.trim() : `https://${text.trim()}`) } catch { return { problem: 'Paste the link to a Pinterest board.' } }
  const host = url.hostname.toLowerCase()
  if (host === 'pin.it') return { problem: 'That’s a short link. Open it, then copy the full address of the board from your browser.' }
  if (!/^([a-z]{2,3}\.)?pinterest\.(com|[a-z]{2,3}|co\.[a-z]{2}|com\.[a-z]{2})$/.test(host)) return { problem: 'That isn’t a Pinterest link.' }
  const [who, board] = url.pathname.split('/').filter(Boolean)
  if (!who || NOT_BOARDS.includes(who)) return { problem: 'Open the board itself, then copy its link.' }
  const isBoard = board && !board.startsWith('_')
  let name = who
  if (isBoard) { try { name = decodeURIComponent(board).replace(/-+/g, ' ').trim() } catch { name = board } }
  return { board: { id: `https://www.pinterest.com/${who}/${isBoard ? `${board}/` : ''}`, name: name[0].toUpperCase() + name.slice(1) } }
}

// The first widget is 'pinterest', the ones after it 'pinterest-2' and up. Each
// keeps its own board, shape and size under that name.
export const isPins = id => /^pinterest(-\d+)?$/.test(id)
const MOST = 6
export function nextPins(order) {
  const free = Array.from({ length: MOST }, (_, i) => (i ? `pinterest-${i + 1}` : 'pinterest')).find(id => !order.some(c => c.id === id))
  return free || null
}

export const isBoardLink = link => /^https:\/\/www\.pinterest\.com\/[^/]+\/([^/]+\/)?$/.test(link || '')
