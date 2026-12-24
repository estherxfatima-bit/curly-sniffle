// What a business's folder is covered in. `cover` holds either the path of an
// uploaded photo or "pattern:" and a pattern's name or a colour; with neither, it gets one of these to start.
export const PATTERNS = [
  ['leopard', 'Leopard'], ['dalmatian', 'Dalmatian'], ['croc-wine', 'Wine croc'], ['tortoiseshell', 'Tortoiseshell'], ['speckle', 'Speckle'], ['petals', 'Petals'],
  ['croc-black', 'Black croc'], ['marble', 'Marble'], ['gingham', 'Gingham'], ['stripe', 'Stripe'],
]
export const PLAINS = [
  ['#e9a6b5', 'Blush'], ['#c8354a', 'Cherry'], ['#6b1c30', 'Wine'], ['#e58a4e', 'Apricot'], ['#f0cf7a', 'Butter'], ['#a9b98f', 'Sage'],
  ['#24503c', 'Forest'], ['#9cc3dd', 'Sky'], ['#24386b', 'Navy'], ['#b9a3dc', 'Lilac'], ['#6d4632', 'Chocolate'], ['#f1e6d6', 'Cream'], ['#26211f', 'Black'],
]
const PREFIX = 'pattern:'
export const patternCover = name => PREFIX + name
export const isPhoto = cover => !!cover && !cover.startsWith(PREFIX)
export function patternOf(area) {
  if (area.cover?.startsWith(PREFIX)) return area.cover.slice(PREFIX.length)
  return PATTERNS[(parseInt(area.id.slice(-1), 16) + 2) % 6][0] // the last character differs between businesses
}
export const colourOf = name => (/^#[0-9a-f]{6}$/i.test(name) ? name : null)
export const patternUrl = name => (PATTERNS.some(([id]) => id === name) ? `/folders/${name}.webp` : null)
