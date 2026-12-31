self.addEventListener('activate', (event) => {
    event.waitUntil(Promise.all(['scripts', 'static-resources'].map((name) => caches.delete(name))));
});
