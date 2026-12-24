// The look is one light beige for the whole app. What people choose is the colour
// of the dashboard header (panel) and the words on it (on).
export const LOOKS = [
  { id: 'plain', name: 'Beige', panel: '#dfceb2', on: '#2c1a11', dot: '#a87f5a' },
  { id: 'biscuit', name: 'Brick', panel: '#b83d26', on: '#fdf0e0' },
  { id: 'papaya', name: 'Papaya', panel: '#d9541e', on: '#fff1e0' },
  { id: 'pink', name: 'Hot pink', panel: '#c91f63', on: '#ffeef0' },
  { id: 'olive', name: 'Olive', panel: '#5c6526', on: '#f7f1d8' },
  { id: 'cobalt', name: 'Cobalt', panel: '#1d3fd1', on: '#f2f0e6' },
  { id: 'lilac', name: 'Plum', panel: '#5b3f8c', on: '#f3edfb' },
]

export const BASE = {
  light: { page: '#efe5d4', card: '#f8f2e7', soft: '#e5d8c1', line: '#dccdb3', edge: '#b9a482', text: '#2c1a11', accent: '#4a2618' },
  dark: { page: '#1a1410', card: '#261e18', soft: '#322820', line: '#42362b', edge: '#66564a', text: '#f3ebdf', accent: '#a87f5a' },
}

export const lookBy = id => LOOKS.find(l => l.id === id) || null

const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
const mix = (a, b, t) => '#' + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('')

const MORE = {
  light: { creative: '#8c5606', finance: '#256544', wellness: '#576324', personal: '#a42c50', danger: '#a82f19', success: '#256544', warning: '#8c5606' },
  dark: { creative: '#d69a3a', finance: '#5fae83', wellness: '#a0b055', personal: '#e07792', danger: '#ec7257', success: '#5fae83', warning: '#d69a3a' },
}

export function lookVars(look, dark) {
  const c = dark ? BASE.dark : BASE.light
  const vars = {
    '--bg': c.page, '--bg-2': c.soft, '--bg-3': mix(c.soft, c.line, .5), '--bg-4': c.line, '--card-bg': c.card,
    '--border': c.line, '--border-light': c.edge,
    '--text': c.text, '--text-2': mix(c.text, c.page, .2), '--text-3': mix(c.text, c.page, dark ? .36 : .28),
    '--look-panel': look.panel, '--look-on': look.on, '--look-dot': look.dot || look.panel,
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
