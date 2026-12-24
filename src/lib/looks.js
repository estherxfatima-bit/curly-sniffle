// The looks someone can choose in Settings. Everything else in the app reads
// the same colour tokens, so a look only has to say what its colours are.
// page/card/soft/line/edge: surfaces. panel: the header block. print: its pattern, or null for none.
export const LOOKS = [
  { id: 'plain', name: 'Plain', note: 'Beige and white, no print',
    panel: '#dfceb2', on: '#2c1a11', print: null, ink: '#fdfaf4', ground: '#fdfaf4', dot: '#a87f5a',
    light: { page: '#efe5d4', card: '#fdfaf4', soft: '#e5d8c1', line: '#dccdb3', edge: '#b9a482', text: '#2c1a11', accent: '#4a2618' },
    dark: { page: '#1a1410', card: '#261e18', soft: '#322820', line: '#42362b', edge: '#66564a', text: '#f3ebdf', accent: '#a87f5a' } },
  { id: 'biscuit', name: 'Biscuit', note: 'Warm beige, brick, zebra',
    panel: '#b83d26', on: '#fdf0e0', print: 'zebra', ink: '#4a2a1b', ground: '#f3e6d1', dot: '#d8432d',
    light: { page: '#ead9bd', card: '#f3e7d3', soft: '#e0cba8', line: '#d8c19a', edge: '#b99b70', text: '#2c1a11', accent: '#4a2618' },
    dark: { page: '#1d120c', card: '#2a1b13', soft: '#36241a', line: '#463022', edge: '#6b4c37', text: '#f5e7d3', accent: '#c4713f' } },
  { id: 'cobalt', name: 'Cobalt', note: 'Electric blue, ink spots',
    panel: '#1d3fd1', on: '#f2f0e6', print: 'spots', ink: '#14235e', ground: '#f0e6d2', dot: '#e2502e',
    light: { page: '#d9dfec', card: '#e8ecf4', soft: '#c8d1e4', line: '#bcc7de', edge: '#8797bd', text: '#131a36', accent: '#1d3fd1' },
    dark: { page: '#0d1124', card: '#161c36', soft: '#1f2747', line: '#2c365e', edge: '#475489', text: '#e9ecf8', accent: '#5b7bff' } },
  { id: 'papaya', name: 'Papaya', note: 'Orange, seeds, dark brown',
    panel: '#d9541e', on: '#fff1e0', print: 'seeds', ink: '#2b1610', ground: '#f3a45f', dot: '#d9541e',
    light: { page: '#f3d9ba', card: '#f9e8d3', soft: '#ecc9a0', line: '#e4bd90', edge: '#c08e58', text: '#2e180f', accent: '#a63c10' },
    dark: { page: '#1f100a', card: '#2e1a10', soft: '#3b2316', line: '#4e301f', edge: '#7a4d33', text: '#fbe7d2', accent: '#d9642c' } },
  { id: 'pink', name: 'Hot pink', note: 'Pink, wine, tiger',
    panel: '#c91f63', on: '#ffeef0', print: 'tiger', ink: '#5a1030', ground: '#f3b3c3', dot: '#c91f63',
    light: { page: '#efd5d8', card: '#f7e6e6', soft: '#e6c1c7', line: '#dcb2ba', edge: '#b98390', text: '#34101e', accent: '#7a1640' },
    dark: { page: '#1e0b13', card: '#2c131e', soft: '#3a1b29', line: '#4d2638', edge: '#7a4259', text: '#fae3e8', accent: '#d94a80' } },
  { id: 'olive', name: 'Olive', note: 'Green, mustard, leopard',
    panel: '#5c6526', on: '#f7f1d8', print: 'leopard', ink: '#33240f', ground: '#dcb044', dot: '#c0561f',
    light: { page: '#dcdabf', card: '#eae8d3', soft: '#cbc9a6', line: '#bfbd97', edge: '#94926a', text: '#21230f', accent: '#474f18' },
    dark: { page: '#13140a', card: '#1f2112', soft: '#2a2d19', line: '#3a3e24', edge: '#5d633c', text: '#efeed9', accent: '#8a9440' } },
  { id: 'lilac', name: 'Lilac', note: 'Lilac, plum, croc',
    panel: '#5b3f8c', on: '#f3edfb', print: 'croc', ink: '#8f80c4', ground: '#c9bfe6', dot: '#d2552f',
    light: { page: '#dcd6e6', card: '#eae6f0', soft: '#ccc3dc', line: '#bfb5d2', edge: '#9486b0', text: '#221733', accent: '#5b3f8c' },
    dark: { page: '#130e1d', card: '#1e172c', soft: '#2a213c', line: '#3a2f52', edge: '#5f4f82', text: '#ece6f7', accent: '#9272cf' } },
]

export const lookBy = id => LOOKS.find(l => l.id === id) || null
export const printUrl = name => `/prints/${name}.webp`

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
const mix = (a, b, t) => '#' + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('')

const MORE = {
  light: { creative: '#8c5606', finance: '#256544', wellness: '#576324', personal: '#a42c50', danger: '#a82f19', success: '#256544', warning: '#8c5606' },
  dark: { creative: '#d69a3a', finance: '#5fae83', wellness: '#a0b055', personal: '#e07792', danger: '#ec7257', success: '#5fae83', warning: '#d69a3a' },
}

export function lookVars(look, dark) {
  const c = dark ? look.dark : look.light
  const vars = {
    '--bg': c.page, '--bg-2': c.soft, '--bg-3': mix(c.soft, c.line, .5), '--bg-4': c.line, '--card-bg': c.card,
    '--border': c.line, '--border-light': c.edge,
    '--text': c.text, '--text-2': mix(c.text, c.page, .2), '--text-3': mix(c.text, c.page, dark ? .36 : .28),
    '--look-panel': look.panel, '--look-on': look.on, '--look-ink': look.ink, '--look-ground': look.ground, '--look-dot': look.dot,
    '--look-print': look.print ? `url(${printUrl(look.print)})` : 'none',
    '--shadow': 'none', '--shadow-card': 'none', '--shadow-lg': '0 10px 30px rgba(20,10,5,.22)',
  }
  const hues = { career: c.accent, business: c.accent, learning: c.accent, ...MORE[dark ? 'dark' : 'light'] }
  for (const [name, hue] of Object.entries(hues)) {
    vars[`--${name}`] = hue
    if (['danger', 'success', 'warning'].includes(name)) continue
    vars[`--${name}-tint`] = mix(c.card, hue, .13)
    vars[`--${name}-dim`] = mix(c.page, hue, .16)
  }
  return vars
}
