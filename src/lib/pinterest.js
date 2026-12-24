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

export const isBoardLink = link => /^https:\/\/www\.pinterest\.com\/[^/]+\/([^/]+\/)?$/.test(link || '')
