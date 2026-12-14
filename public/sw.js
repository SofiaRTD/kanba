// Minimal service worker so the tracker can be installed on a phone's home screen.
// It never caches tracker data: everything always comes live from the server.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate') return;
  event.respondWith(
    fetch(event.request).catch(
      () =>
        new Response(
          '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="font-family:system-ui;padding:2rem;text-align:center"><h1>You are offline</h1><p>The tracker needs a connection. It will load again when you are back online.</p></body>',
          { headers: { 'content-type': 'text/html' } },
        ),
    ),
  );
});
