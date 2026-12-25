
      (() => {
        const offlineNotice = document.getElementById('networkOfflineNotice');
        const updateNetworkNotice = () => { if (offlineNotice) offlineNotice.hidden = navigator.onLine; };
        window.addEventListener('online', updateNetworkNotice);
        window.addEventListener('offline', updateNetworkNotice);
        updateNetworkNotice();

        /* ---- Gestion conflits / mises à jour PWA ---- */
        if (!('serviceWorker' in navigator) || location.protocol !== 'https:') return;

        let refreshing = false;
        // Quand un nouveau SW prend le contrôle → recharger une seule fois.
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (refreshing) return;
          refreshing = true;
          location.reload();
        });

        const registerAndWatch = async () => {
          try {
            const reg = await navigator.serviceWorker.register('/service-worker.js', { scope: '/' });

            // Demande une vérif de mise à jour au démarrage + à chaque retour online.
            const check = () => { try { reg.update(); } catch (e) {} };
            check();
            window.addEventListener('online', check);
            // Toutes les 30 min si l’onglet reste ouvert.
            setInterval(check, 30 * 60 * 1000);

            // Nouveau SW en attente → activation immédiate (évite double version).
            const promote = (worker) => {
              if (!worker || worker.state === 'redundant') return;
              if (worker.state === 'installed' && navigator.serviceWorker.controller) {
                worker.postMessage({ type: 'SKIP_WAITING' });
              }
              worker.addEventListener('statechange', () => {
                if (worker.state === 'installed' && navigator.serviceWorker.controller) {
                  worker.postMessage({ type: 'SKIP_WAITING' });
                }
              });
            };
            if (reg.waiting) promote(reg.waiting);
            reg.addEventListener('updatefound', () => promote(reg.installing));

            // Helper debug / maintenance (console) : vider caches puis recharger.
            window.sqClearPwaCaches = async () => {
              const ready = await navigator.serviceWorker.ready;
              ready.active && ready.active.postMessage({ type: 'CLEAR_CACHES' });
              if (window.caches) {
                const keys = await caches.keys();
                await Promise.all(keys.map(k => caches.delete(k)));
              }
              location.reload();
            };
          } catch (error) {
            console.warn('Installation PWA indisponible :', error);
          }
        };

        if (document.readyState === 'complete') registerAndWatch();
        else window.addEventListener('load', registerAndWatch, { once: true });
      })();
    