/* Revalorisation Management — Service Worker
   Objectif : éviter les conflits entre anciennes et nouvelles versions PWA.
   - Une seule version de cache active (CACHE_NAME)
   - Purge de TOUS les autres caches à l’activation
   - HTML toujours réseau d’abord (mise à jour immédiate si online)
   - service-worker.js / API jamais mis en cache
*/
const CACHE_NAME = 'rm-pwa-v25-adaptive-workspace';
const APP_SHELL = ['/', '/index.html', '/manifest.webmanifest', '/manifest.webmanifest?v=25', '/icons/icon-192.png?v=25', '/icons/icon-512.png?v=25', '/icons/icon-maskable-192.png?v=25', '/icons/icon-maskable-512.png?v=25', '/icons/apple-touch-icon.png?v=25', '/icons/favicon-32.png?v=25', '/icons/favicon-48.png?v=25',
  '/css/app.css?v=25', '/css/shell.css?v=25', '/css/horizon.css?v=25', '/css/horizon-adaptive.css?v=25', '/js/13-horizon-adaptive.js?v=25', '/js/09-shell.js?v=25', '/js/10-react-shell.js?v=25', '/js/11-horizon.js?v=25', '/js/12-horizon-dashboard.js?v=25', '/js/01-base-dialogues.js?v=25', '/js/02-sessions-droits.js?v=25', '/js/03-tableaux-references.js?v=25', '/js/04-excel-synthese.js?v=25', '/js/05-rendu-interface.js?v=25', '/js/06-logistique.js?v=25', '/js/07-modules.js?v=25', '/js/08-pwa.js?v=25'];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(APP_SHELL.map(async url => {
      try {
        const response = await fetch(url, { cache: 'reload' });
        if (response && response.ok) await cache.put(url, response.clone());
      } catch (error) {
        // Icône / manifeste manquant : ne pas bloquer l’installation.
      }
    }));
    // Prend la main dès que possible (évite deux SW en parallèle trop longtemps).
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // Purge agressive : tout cache qui n’est pas la version courante.
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter(key => key !== CACHE_NAME)
        .map(key => caches.delete(key))
    );
    // Navigation preload si dispo (réduit les courses réseau/SW).
    if (self.registration.navigationPreload) {
      try { await self.registration.navigationPreload.enable(); } catch (e) {}
    }
    await self.clients.claim();
  })());
});

// Message client → SW (forcer activation / vider le cache).
self.addEventListener('message', event => {
  const data = event.data || {};
  if (data === 'SKIP_WAITING' || data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (data === 'CLEAR_CACHES' || data.type === 'CLEAR_CACHES') {
    event.waitUntil((async () => {
      const keys = await caches.keys();
      await Promise.all(keys.map(key => caches.delete(key)));
      const clients = await self.clients.matchAll({ type: 'window' });
      clients.forEach(client => client.postMessage({ type: 'CACHES_CLEARED' }));
    })());
  }
});

function isBypassPath(pathname) {
  return (
    pathname === '/service-worker.js' ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/cdn-cgi/')
  );
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  let url;
  try { url = new URL(request.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;
  if (isBypassPath(url.pathname)) return;

  // Navigations HTML : réseau d’abord, cache uniquement en secours offline.
  if (request.mode === 'navigate' || (request.headers.get('accept') || '').includes('text/html')) {
    event.respondWith((async () => {
      try {
        const preload = await event.preloadResponse;
        const response = preload || await fetch(request, { cache: 'no-store' });
        if (response && response.ok && response.type === 'basic') {
          const cache = await caches.open(CACHE_NAME);
          // Une seule entrée HTML de secours, toujours la plus récente online.
          await cache.put('/', response.clone());
          await cache.put('/index.html', response.clone());
        }
        return response;
      } catch (error) {
        const cached =
          (await caches.match(request)) ||
          (await caches.match('/')) ||
          (await caches.match('/index.html'));
        if (cached) return cached;
        return new Response(
          'Connexion indisponible. Connectez-vous à Internet puis réessayez.',
          { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }
        );
      }
    })());
    return;
  }

  // Styles et scripts : réseau d’abord, cache en secours hors ligne.
  if (url.pathname.startsWith('/js/') || url.pathname.startsWith('/css/')) {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response && response.ok && response.type === 'basic') {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        return (await caches.match(request)) || Response.error();
      }
    })());
    return;
  }

  // Manifeste : réseau d’abord (évite un vieux manifest bloquant l’install).
  if (url.pathname === '/manifest.webmanifest' || url.pathname.endsWith('.webmanifest')) {
    event.respondWith((async () => {
      try {
        const response = await fetch(request, { cache: 'no-store' });
        if (response && response.ok && response.type === 'basic') {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        return (await caches.match(request)) || Response.error();
      }
    })());
    return;
  }

  // Icônes : cache d’abord (stables), puis réseau.
  if (url.pathname.startsWith('/icons/')) {
    event.respondWith((async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response && response.ok && response.type === 'basic') {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        return cached || Response.error();
      }
    })());
  }
});
