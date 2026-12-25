self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()))

const windows = () => self.clients.matchAll({ type: 'window', includeUncontrolled: true })

self.addEventListener('push', event => {
  let data = {}
  try { data = event.data ? event.data.json() : {} } catch (err) { console.error('[sw] failed to parse push payload', err) }
  event.waitUntil(Promise.all([
    self.registration.showNotification(data.title || 'Life OS', {
      body: data.body || '',
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: data.tag || undefined,
      data: { url: data.url || '/' },
    }).catch(err => console.error('[sw] showNotification failed', err)),
    // Anywhere Life OS is already open, show it straight away.
    windows().then(list => list.forEach(w => w.postMessage({ type: 'alerts' }))),
    self.navigator.setAppBadge?.().catch(() => {}),
  ]))
})

self.addEventListener('notificationclick', event => {
  event.notification.close()
  const url = new URL(event.notification.data?.url || '/', self.location.origin).href
  event.waitUntil(windows().then(async list => {
    const open = list.find(w => new URL(w.url).origin === self.location.origin)
    if (!open) return self.clients.openWindow(url)
    await open.focus().catch(() => {})
    return open.navigate(url).catch(() => self.clients.openWindow(url))
  }))
})
