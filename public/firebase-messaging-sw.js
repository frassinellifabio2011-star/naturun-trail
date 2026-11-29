// Mostra le notifiche di Naturun&Trail anche ad app chiusa.
// Il server (GitHub Actions → Firebase Cloud Messaging) manda solo dati: titolo, testo e pagina da aprire.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('push', (e) => {
  let msg = {}
  try {
    msg = e.data ? e.data.json() : {}
  } catch {
    msg = { data: { body: e.data && e.data.text() } }
  }
  const d = msg.data || msg.notification || {}
  e.waitUntil(
    self.registration.showNotification(d.title || 'Naturun&Trail', {
      body: d.body || '',
      icon: 'icon-192.png',
      badge: 'icon-192.png',
      tag: d.tag || undefined, // stessa etichetta = sostituisce la precedente invece di accumularsi
      data: { url: d.url || '#/' },
    }),
  )
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const base = new URL('./', self.location.href).href
  const target = base + (e.notification.data && e.notification.data.url ? e.notification.data.url : '#/')
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      // se l'app è già aperta la portiamo davanti, altrimenti la apriamo
      for (const c of list)
        if (c.url.startsWith(base)) {
          c.navigate(target).catch(() => {})
          return c.focus()
        }
      return self.clients.openWindow(target)
    }),
  )
})
