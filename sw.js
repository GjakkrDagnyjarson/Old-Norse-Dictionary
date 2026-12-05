self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.map(k => caches.delete(k))))
      .then(() => self.registration.unregister())
      .then(() => self.clients.matchAll())
      .then(clients => clients.forEach(c => c.navigate(c.url)))
  );
});

// v1796370594

// v1796370814

// v1796446299

// v1796446442

// v1796446706

// v1796447259

// v1796447442

// v1796447834

// v1796448483
