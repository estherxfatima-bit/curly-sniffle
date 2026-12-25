// Links that lead to one exact thing: ?find=<id> on a page. `at` remembers where
// the owner keeps it, so a reply opens the same thing from the other side.
export const findLink = (page, id) => (id ? `${page}?find=${id}` : page)

const OWN_PAGE = ['/', '/weekly', '/goals', '/habits']

// The link for the person at the other end of a nudge. me is whoever is replying.
export function otherSide(link, me) {
  if (!link) return null
  const url = new URL(link, 'https://x'), id = url.searchParams.get('find'), at = url.searchParams.get('at')
  if (url.pathname.startsWith('/business')) return link
  if (!id) return url.pathname.startsWith('/partners') ? link : '/partners'
  if (OWN_PAGE.includes(at)) return findLink(at, id)
  const page = ['/goals', '/habits'].includes(url.pathname) ? `/partners/${me}/compare` : '/partners'
  return `${page}?find=${id}&at=${encodeURIComponent(url.pathname)}`
}
