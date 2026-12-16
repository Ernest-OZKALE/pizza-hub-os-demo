(function () {
  const socket = io({ transports: ['websocket', 'polling'] });
  const COMPLETED_RETENTION_MS = 5 * 60 * 1000;
  const CALLOUT_DURATION_MS = 4000;

  let readyOrders = new Set();
  let cookingOrders = new Set();
  let completedOrders = new Map();
  let newlyReadyMap = new Map();
  let lastReadyOrderId = null;
  let calloutQueue = [];
  let isShowingCallout = false;

  function markNewlyReady(orderId, durationMs = 5000) {
    const id = parseInt(orderId, 10);
    const exp = Date.now() + durationMs;
    newlyReadyMap.set(id, exp);
    setTimeout(() => {
      if (newlyReadyMap.get(id) === exp) {
        newlyReadyMap.delete(id);
        const el = document.getElementById(`ready-${id}`);
        if (el) el.classList.remove('ph-pickup-halo-5s');
      }
    }, durationMs + 100);
  }

  function stripPictographs(str) {
    return String(str || '').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '').trim();
  }

  setInterval(() => {
    document.getElementById('clock').innerText = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }, 1000);

  let audioCtx = null;
  function playReadyChime() {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;
      const osc1 = audioCtx.createOscillator();
      const gain1 = audioCtx.createGain();
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(659.25, now);
      osc1.frequency.setValueAtTime(880, now + 0.14);
      gain1.gain.setValueAtTime(0.35, now);
      gain1.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);
      osc1.connect(gain1);
      gain1.connect(audioCtx.destination);
      osc1.start(now);
      osc1.stop(now + 1.4);
    } catch (e) {}
  }

  function announceVoice(orderId) {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        const utterance = new SpeechSynthesisUtterance(`Commande numéro ${orderId}, prête à retirer au comptoir`);
        utterance.lang = 'fr-FR';
        utterance.rate = 1.05;
        window.speechSynthesis.speak(utterance);
      } catch (e) {}
    }
  }

  function triggerReadyCallout(orderId) {
    calloutQueue.push(orderId);
    processCalloutQueue();
  }

  function processCalloutQueue() {
    if (isShowingCallout || calloutQueue.length === 0) return;
    isShowingCallout = true;
    const orderId = calloutQueue.shift();

    const overlay = document.getElementById('ready-callout-overlay');
    const numEl = document.getElementById('callout-order-number');
    if (numEl) numEl.innerText = `#${orderId}`;

    playReadyChime();
    announceVoice(orderId);

    const body = document.getElementById('pickup-body');
    body.classList.add('flash-ready');

    if (overlay) {
      overlay.classList.remove('hidden');
      overlay.classList.add('flex');
    }

    setTimeout(() => {
      if (overlay) {
        overlay.classList.add('hidden');
        overlay.classList.remove('flex');
      }
      body.classList.remove('flash-ready');
      markNewlyReady(orderId, 5000);
      renderPickup();
      isShowingCallout = false;
      processCalloutQueue();
    }, CALLOUT_DURATION_MS);
  }

  function cleanupCompletedOrders(now = Date.now()) {
    let changed = false;
    completedOrders.forEach((completedAt, id) => {
      if (now - completedAt >= COMPLETED_RETENTION_MS) {
        completedOrders.delete(id);
        readyOrders.delete(id);
        changed = true;
      }
    });
    if (changed) renderPickup();
  }
  setInterval(() => cleanupCompletedOrders(), 15000);

  function renderPickup() {
    const cookBox = document.getElementById('list-cooking');
    const readyBox = document.getElementById('list-ready');
    const now = Date.now();

    cookBox.innerHTML = '';
    readyBox.innerHTML = '';

    if (cookingOrders.size === 0) {
      cookBox.innerHTML = `
        <div class="col-span-full py-12 text-center text-[#71717A] font-mono-num text-sm uppercase tracking-widest">
          Aucune commande en cours de préparation
        </div>
      `;
    } else {
      cookingOrders.forEach(id => {
        cookBox.innerHTML += `
          <div id="cook-${id}" class="bg-[#1C1C22] border border-[#2E2E36] rounded-xl p-4 text-center flex flex-col items-center justify-center">
            <span class="font-mono-num text-4xl md:text-5xl font-extrabold text-[#D4D4D8] leading-none">#${id}</span>
            <span class="font-mono-num text-[10px] font-bold text-[#71717A] uppercase tracking-widest mt-2">EN CUISINE</span>
          </div>
        `;
      });
    }

    if (readyOrders.size === 0) {
      readyBox.innerHTML = `
        <div class="col-span-full py-14 text-center text-[#86EFAC]/60 font-mono-num text-base font-bold uppercase tracking-widest">
          Votre numéro s'affichera ici dès qu'il sera prêt
        </div>
      `;
    } else {
      readyOrders.forEach(id => {
        const isPicked = completedOrders.has(id);
        const isLatest = !isPicked && Number(id) === Number(lastReadyOrderId);
        const hasHalo = !isPicked && (newlyReadyMap.get(parseInt(id, 10)) || 0) > now;
        let cardClass = 'bg-[#FFFFFF] text-[#111111] border-2 border-[#22C55E] shadow-[0_12px_30px_rgba(34,197,94,0.25)]';
        let numClass = 'text-[#111111]';
        let pillClass = 'bg-[#16A34A] text-[#FFFFFF]';
        if (isPicked) {
          cardClass = 'bg-[#1A1D1B] text-[#71717A] border border-[#2E3630] opacity-70';
          numClass = 'text-[#71717A]';
          pillClass = 'bg-[#27272A] text-[#A1A1AA]';
        } else if (isLatest || hasHalo) {
          cardClass = 'bg-[#F2B705] text-[#111111] border-4 border-[#FFFFFF] shadow-[0_16px_44px_rgba(242,183,5,0.45)]';
          numClass = 'text-[#111111]';
          pillClass = 'bg-[#111111] text-[#F2B705]';
        }

        readyBox.innerHTML += `
          <div id="ready-${id}" class="${hasHalo ? 'ph-pickup-halo-5s' : 'card-ready-enter'} ${cardClass} rounded-2xl p-6 text-center flex flex-col items-center justify-center">
            ${(isLatest || hasHalo) ? '<span class="mb-2 bg-[#16A34A] text-[#FFFFFF] font-mono-num text-xs font-black px-3 py-1 rounded-full uppercase tracking-widest">🔔 NOUVEL APPEL</span>' : ''}
            <span class="font-mono-num text-7xl md:text-8xl xl:text-9xl font-black ${numClass} leading-none tracking-tight">#${id}</span>
            ${buzzerByOrder.get(Number(id)) ? `<span class="mt-2 px-3 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] border border-[#F59E0B] font-mono-num text-xs font-black uppercase">🔔 BIPEUR #${buzzerByOrder.get(Number(id))}</span>` : ''}
            <span class="font-mono-num text-xs ${pillClass} font-black mt-3 uppercase tracking-widest px-4 py-1.5 rounded-full">
              ${isPicked ? '✓ RETIRÉE' : 'PRÊT AU COMPTOIR'}
            </span>
          </div>
        `;
      });
    }

    document.getElementById('badge-count-cook').innerText = cookingOrders.size;
    document.getElementById('badge-count-ready').innerText = readyOrders.size;

    const etaEl = document.getElementById('pickup-eta-badge');
    if (etaEl) {
      const cookCount = cookingOrders.size;
      if (cookCount === 0) {
        etaEl.innerText = 'SERVICE FLUIDE // IMMÉDIAT';
      } else {
        const estMin = Math.min(25, 4 + cookCount * 3);
        etaEl.innerText = `ATTENTE ESTIMÉE : ~${estMin} MIN`;
      }
    }
  }

  const buzzerByOrder = new Map();

  async function loadOrders() {
    try {
      const res = await fetch('/api/pickup/queue');
      const orders = await res.json();

      cookingOrders.clear();
      readyOrders.clear();

      (Array.isArray(orders) ? orders : []).forEach(o => {
        if (o.bipper_number) buzzerByOrder.set(Number(o.id), String(o.bipper_number).replace(/[^A-Za-z0-9-]/g, ''));
        if (o.kds_stage === 'ready') {
          readyOrders.add(o.id);
          if (!lastReadyOrderId || o.id > lastReadyOrderId) lastReadyOrderId = o.id;
        } else {
          cookingOrders.add(o.id);
        }
      });

      renderPickup();
    } catch (err) {
      console.error('Erreur chargement pickup:', err);
    }
  }

  socket.on('pickup_queue_updated', (order) => {
    if (!order || !order.id) return;
    const numId = parseInt(order.id, 10);
    if (order.status === 'cancelled' || order.kds_stage === 'cancelled') {
      cookingOrders.delete(numId);
      readyOrders.delete(numId);
      renderPickup();
      return;
    }
    if (order.status === 'completed' || order.kds_stage === 'completed') {
      cookingOrders.delete(numId);
      if (!completedOrders.has(numId)) completedOrders.set(numId, Date.now());
      renderPickup();
      return;
    }
    completedOrders.delete(numId);
    if (order.kds_stage === 'ready') {
      cookingOrders.delete(numId);
      readyOrders.add(numId);
      lastReadyOrderId = numId;
      markNewlyReady(numId, 5000);
      renderPickup();
      triggerReadyCallout(numId);
    } else {
      readyOrders.delete(numId);
      cookingOrders.add(numId);
      renderPickup();
    }
  });

  socket.on('new_order', (order) => {
    const numId = parseInt(order.id, 10);
    completedOrders.delete(numId);
    if (order.kds_stage === 'ready') {
      cookingOrders.delete(numId);
      readyOrders.add(numId);
      lastReadyOrderId = numId;
      markNewlyReady(numId, 5000);
      renderPickup();
      triggerReadyCallout(numId);
    } else {
      cookingOrders.add(numId);
      renderPickup();
    }
  });

  socket.on('kds_stage_changed', ({ id, stage }) => {
    const numId = parseInt(id, 10);
    if (stage === 'ready') {
      completedOrders.delete(numId);
      cookingOrders.delete(numId);
      readyOrders.add(numId);
      lastReadyOrderId = numId;
      markNewlyReady(numId, 5000);
      renderPickup();
      triggerReadyCallout(numId);
    } else if (stage === 'completed') {
      cookingOrders.delete(numId);
      completedOrders.set(numId, Date.now());
      if (Number(lastReadyOrderId) === numId) lastReadyOrderId = null;
      renderPickup();
    } else {
      completedOrders.delete(numId);
      readyOrders.delete(numId);
      cookingOrders.add(numId);
      renderPickup();
    }
  });

  socket.on('order_recalled', (order) => {
    if (!order || !order.id) return;
    const numId = parseInt(order.id, 10);
    completedOrders.delete(numId);
    if (order.kds_stage === 'ready') {
      cookingOrders.delete(numId);
      readyOrders.add(numId);
      lastReadyOrderId = numId;
    } else {
      readyOrders.delete(numId);
      cookingOrders.add(numId);
    }
    renderPickup();
  });

  socket.on('order_updated', (order) => {
    if (!order || !order.id) return;
    const numId = parseInt(order.id, 10);
    if (order.status === 'completed') {
      cookingOrders.delete(numId);
      if (!completedOrders.has(numId)) completedOrders.set(numId, Date.now());
      renderPickup();
    }
  });

  function applyTicker(rawText) {
    const clean = stripPictographs(rawText);
    if (!clean) return;
    const el = document.getElementById('pickup-ticker-text');
    if (el) {
      const spanA = document.createElement('span');
      spanA.textContent = clean;
      const sep = document.createElement('span');
      sep.textContent = '//';
      const spanB = document.createElement('span');
      spanB.textContent = clean;
      el.innerHTML = '';
      el.appendChild(spanA);
      el.appendChild(sep);
      el.appendChild(spanB);
    }
  }

  async function loadBrandingTicker() {
    try {
      const res = await fetch('/api/settings');
      if (!res.ok) return;
      const settings = await res.json();
      if (settings?.branding?.ticker_text) applyTicker(settings.branding.ticker_text);
    } catch (e) {}
  }

  socket.on('branding_updated', (data) => {
    const t = data?.data?.ticker_text || data?.ticker_text;
    if (t) applyTicker(t);
  });

  socket.on('settings_updated', (settings) => {
    const t = settings?.branding?.ticker_text || settings?.data?.ticker_text;
    if (t) applyTicker(t);
  });

  loadBrandingTicker();
  loadOrders();
})();
