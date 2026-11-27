self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  let data = {
    title: 'Super Nova — تنبيه جديد',
    body: 'يوجد تحديث جديد في حسابك على منصة Super Nova.',
    url: '/',
    tag: 'sn-push'
  };
  try {
    if (event.data) {
      const parsed = event.data.json();
      data = Object.assign(data, parsed || {});
    }
  } catch {
    try {
      const txt = event.data ? event.data.text() : '';
      if (txt) data.body = txt;
    } catch {
      /* ignore */
    }
  }

  event.waitUntil(
    self.registration.showNotification(data.title || 'Super Nova', {
      body: data.body || '',
      icon: '/assets/aistudio/1795307023488_86abd891.jpg',
      badge: '/assets/aistudio/1795307023488_86abd891.jpg',
      dir: 'rtl',
      lang: 'ar',
      tag: data.tag || 'sn-push',
      renotify: true,
      vibrate: [180, 70, 180],
      data: { url: data.url || '/' }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const rawUrl = (event.notification.data && event.notification.data.url) || '/';
  let safeUrl = '/';
  try {
    const parsed = new URL(String(rawUrl), self.location.origin);
    if (parsed.origin === self.location.origin) {
      safeUrl = parsed.pathname + parsed.search + parsed.hash;
    }
  } catch {
    safeUrl = '/';
  }
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsArr) => {
      for (const client of clientsArr) {
        if ('focus' in client) {
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(safeUrl);
      }
      return undefined;
    })
  );
});
