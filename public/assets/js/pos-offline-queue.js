(function () {
  'use strict';

  const DB_NAME = 'ph_pos_offline_db_v10';
  const STORE_NAME = 'pending_orders';

  function openOfflineDb() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error('IndexedDB indisponible'));
      const req = window.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const os = db.createObjectStore(STORE_NAME, { keyPath: 'client_uuid' });
          os.createIndex('created_at', 'created_at', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Erreur IndexedDB'));
    });
  }

  function genUuid() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return 'off-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  async function enqueueOfflineOrder(payload, tenantId) {
    const db = await openOfflineDb();
    const uuid = payload.client_uuid || genUuid();
    const offlineNumber = 'OFF-' + String(Date.now()).slice(-4);
    const record = {
      client_uuid: uuid,
      offline_number: offlineNumber,
      tenant_id: String(tenantId || window.PH_TENANT_ID || 'default'),
      payload: { ...payload, client_uuid: uuid },
      created_at: new Date().toISOString(),
      attempts: 0
    };
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    updateOfflineBadgeUI();
    return record;
  }

  async function listPendingOfflineOrders() {
    try {
      const db = await openOfflineDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).getAll();
        req.onsuccess = () => {
          const list = Array.isArray(req.result) ? req.result : [];
          list.sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
          resolve(list);
        };
        req.onerror = () => reject(req.error);
      });
    } catch (e) {
      return [];
    }
  }

  async function removePendingOfflineOrder(clientUuid) {
    const db = await openOfflineDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(clientUuid);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  let _syncRunning = false;
  async function syncPendingOfflineOrders(fetchFn) {
    if (_syncRunning || !navigator.onLine) return { synced: 0, remaining: (await listPendingOfflineOrders()).length };
    _syncRunning = true;
    let synced = 0;
    try {
      const pending = await listPendingOfflineOrders();
      const runner = typeof fetchFn === 'function' ? fetchFn : window.fetch.bind(window);
      for (const rec of pending) {
        try {
          const res = await runner('/api/orders?module=pos', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-app-module': 'pos' },
            body: JSON.stringify(rec.payload)
          });
          if (res.ok) {
            await removePendingOfflineOrder(rec.client_uuid);
            synced++;
          } else if (res.status >= 400 && res.status < 500 && res.status !== 401 && res.status !== 429) {
            // Permanent validation error: don't block queue forever
            await removePendingOfflineOrder(rec.client_uuid);
          } else {
            break;
          }
        } catch (netErr) {
          break;
        }
      }
      const remaining = (await listPendingOfflineOrders()).length;
      updateOfflineBadgeUI(remaining);
      if (synced > 0 && typeof window.showFeedback === 'function') {
        window.showFeedback(`🔄 ${synced} ticket(s) hors-ligne resynchronisé(s) sans doublon.`, 'ok');
      }
      return { synced, remaining };
    } finally {
      _syncRunning = false;
    }
  }

  async function updateOfflineBadgeUI(countOverride) {
    const banner = document.getElementById('pos-offline-banner');
    const textEl = document.getElementById('pos-offline-banner-text');
    if (!banner || !textEl) return;
    const count = typeof countOverride === 'number' ? countOverride : (await listPendingOfflineOrders()).length;
    const offline = !navigator.onLine;
    if (offline || count > 0) {
      banner.classList.remove('hidden');
      banner.classList.add('flex');
      textEl.textContent = offline
        ? `MODE HORS-LIGNE ACTIF — ${count} ticket(s) en attente de synchronisation`
        : `RESYNCHRONISATION — ${count} ticket(s) hors-ligne en attente`;
    } else {
      banner.classList.add('hidden');
      banner.classList.remove('flex');
    }
  }

  function registerPosServiceWorker() {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw-pos.js').catch(() => {});
    }
    window.addEventListener('online', () => {
      updateOfflineBadgeUI();
      syncPendingOfflineOrders(window.posFetch || window.fetch);
    });
    window.addEventListener('offline', () => {
      updateOfflineBadgeUI();
    });
    setInterval(() => {
      if (navigator.onLine) {
        listPendingOfflineOrders().then((list) => {
          if (list.length > 0) syncPendingOfflineOrders(window.posFetch || window.fetch);
        });
      }
    }, 15000);
    setTimeout(() => updateOfflineBadgeUI(), 1000);
  }

  window.PHPosOffline = {
    genUuid,
    enqueueOfflineOrder,
    listPendingOfflineOrders,
    syncPendingOfflineOrders,
    updateOfflineBadgeUI,
    registerPosServiceWorker
  };
})();
