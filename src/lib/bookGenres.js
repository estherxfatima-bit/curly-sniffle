// The libraries tag a book with dozens of loose words. These are the ones worth choosing by.
const FICTION = [
  ['Thriller', /thriller|suspense/], ['Crime', /myster|detective|crime|police/], ['Romance', /romance|love stor/], ['Fantasy', /fantas|magic|mytholog/], ['Sci-fi', /science fiction|sci-fi|dystopi/],
  ['Historical', /historical fiction|fiction, historical/], ['Horror', /horror|ghost stor/], ['Short stories', /short stor/], ['Classic', /classic literature|\bclassics?\b/], ['Young adult', /young adult|juvenile/], ['Funny', /humou?r|satir|comic nov/],
]
const TRUE = [
  ['Memoir', /memoir|autobiograph|biograph/], ['Creativity', /creativ|artistic process/], ['Self-help', /self-help|self help|personal growth|self-actuali|success|habit/], ['Money', /personal finance|investing|\bwealth/], ['Business', /business|entrepreneur|management|leadership/],
  ['History', /history/], ['Politics', /politic|social justice|feminis|abolition|prison|civil rights/], ['Essays', /essay/], ['Society', /sociolog|\brace\b|race relations|social science|culture/], ['Psychology', /psycholog/], ['Art', /\bart\b|\barts\b|fashion|design|photograph|music/], ['Science', /\bscience\b|physics|biology|nature/], ['Spirituality', /spiritual|religio|philosoph/], ['Food', /cook|food/],
]
export const ALL_GENRES = ['Fiction', 'Non-fiction', ...FICTION.map(g => g[0]), 'Poetry', ...TRUE.map(g => g[0])]
const isFiction = s => /\bfiction\b|\bnovels?\b|romance/.test(s) && !/non-?fiction|science fiction.*history/.test(s)

// Fiction or not first, then the one or two things it's most tagged as.
export function genresFrom(subjects) {
  const list = (subjects || []).map(s => String(s).toLowerCase()).filter(s => !/award|reviewed|bestseller|large type|translations|accessible|protected/.test(s))
  if (!list.length) return []
  const poetry = list.some(s => /\bpoetry\b|\bpoems\b/.test(s)), fiction = list.filter(isFiction).length, story = fiction > 0 && fiction >= list.filter(s => /non-?fiction|biography|autobiograph/.test(s) && !/fiction, bio/.test(s)).length
  const score = (story ? FICTION : TRUE).map(([name, re]) => [name, list.reduce((n, s) => { const hit = (story || !isFiction(s)) && s.match(re); return n + (hit ? (hit[0].length > s.length * .55 ? 2 : 1) : 0) }, 0)]).filter(g => g[1])
  // One passing mention among dozens isn't a genre. A tag that's only that word is.
  const best = score.filter(g => list.length <= 12 || g[1] > 1).sort((a, b) => b[1] - a[1]).slice(0, 2).map(g => g[0])
  if (story) return ['Fiction', ...best]
  if (poetry) return ['Poetry']
  return best.length ? ['Non-fiction', ...best] : list.some(s => /non-?fiction/.test(s)) ? ['Non-fiction'] : []
}

const EN = /\b(the|and|of|with|that|his|her|from|is|in)\b/gi
export const english = t => (t.match(EN) || []).length > t.split(/\s+/).length * .12
// Leaves out the source notes and link lists people add underneath.
export const tidy = t => { const clean = (typeof t === 'string' ? t : t?.value || '').replace(/\r/g, '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').split(/\n\s*-{3,}|\n\s*\*{3,}|\(\[?source|\[source\]|\n\s*\[\d+\]:|\n\s*(also contained in|contains:|see also)/i)[0].replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\[([^\]]+)\]\[\d+\]/g, '$1').replace(/\*\*|__|^#+ /gm, '').replace(/\n{3,}/g, '\n\n').trim(); return clean.length > 2500 ? `${clean.slice(0, clean.lastIndexOf('.', 2500) + 1 || 2500)}` : clean }
