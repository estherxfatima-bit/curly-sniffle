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
  const asked = new URL(event.notification.data?.url || '/', self.location.origin)
  const url = asked.origin === self.location.origin ? asked.href : self.location.origin + '/'
  event.waitUntil(windows().then(async list => {
    // Kept as well as sent: iPhones can open the app without passing on where to go.
    const path = url.slice(self.location.origin.length)
    await caches.open('life-os-alerts').then(box => box.put('/__alert-tapped', new Response(JSON.stringify({ url: path, at: Date.now() })))).catch(() => {})
    const open = list.find(w => w.visibilityState === 'visible') || list[0]
    if (!open) return self.clients.openWindow(url)
    open.postMessage({ type: 'open' })
    return open.focus().catch(() => self.clients.openWindow(url))
  }))
})
