
    // ÉTAT GLOBAL KDS
    const KDS_TENANT_ID = new URLSearchParams(window.location.search).get('tenant') || window.PH_TENANT_ID || 'default';
    const socket = io({ query: { tenant: KDS_TENANT_ID, module: 'kds' }, transports: ['websocket', 'polling'] });
    let orders = [];
    let undoStack = [];
    let currentStation = 'all'; // 'all', 'prep', 'oven', 'ready', 'rush'
    let kitchenStationFilter = 'all'; // 'all', 'hot', 'fryer', 'cold'

    (function initMultiKdsScreenParams() {
      const p = new URLSearchParams(window.location.search);
      const qPost = (p.get('post') || '').trim().toLowerCase();
      const qStation = (p.get('station') || '').trim().toLowerCase();
      const qLabel = (p.get('label') || '').trim();
      if (qLabel) {
        document.title = qLabel + ' — Cuisine KDS';
      }
      window.addEventListener('DOMContentLoaded', () => {
        if (['hot', 'fryer', 'cold'].includes(qPost) && typeof setKitchenStationFilter === 'function') {
          setKitchenStationFilter(qPost);
        }
        if (['prep', 'oven', 'ready'].includes(qStation) && typeof setStation === 'function') {
          setStation(qStation);
        }
        if (qLabel) {
          const host = document.querySelector('header .flex.items-center') || document.querySelector('header');
          if (host && !document.getElementById('kds-screen-badge')) {
            const b = document.createElement('span');
            b.id = 'kds-screen-badge';
            b.textContent = qLabel;
            b.style.cssText = 'margin-left:10px;padding:4px 10px;border-radius:8px;background:#1C1917;color:#FFFFFF;font-size:11px;font-weight:700;letter-spacing:0.02em;white-space:nowrap;';
            host.appendChild(b);
          }
        }
      });
    })();
    let allDaySidebarOpen = false;
    const kdsCheckedLines = new Set();
    function toggleKdsLineDone(orderId, idx) {
      const k = `${orderId}_${idx}`;
      if (kdsCheckedLines.has(k)) kdsCheckedLines.delete(k);
      else kdsCheckedLines.add(k);
      renderKDS();
    }
    let soundEnabled = localStorage.getItem('kds_sound_enabled') !== 'false';
    let kdsRecipesById = {};
    let kdsRecipesByName = {};
    let activeRecipeCtx = null; // { orderId, itemIdx, rushName }
    let kdsToastTimer = null;

    const SVG_SOUND_ON = '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>';
    const SVG_SOUND_OFF = '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';
    const SVG_PRINTER = '<svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>';
    const SVG_RECIPE_BOOK = '<svg class="w-4 h-4 inline-block shrink-0 opacity-70" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/><line x1="9" y1="7" x2="16" y2="7"/><line x1="9" y1="11" x2="14" y2="11"/></svg>';

    // MOTEUR AUDIO SYNTHÉTISÉ (WEB AUDIO API - ZERO DÉPENDANCE EXTERNE)
    let audioCtx = null;
    function getAudioContext() {
      if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      }
      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }
      return audioCtx;
    }

    function playTone(freq, type, duration, delay = 0, gainLevel = 0.2) {
      if (!soundEnabled) return;
      try {
        const ctx = getAudioContext();
        setTimeout(() => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = type;
          osc.frequency.setValueAtTime(freq, ctx.currentTime);
          gain.gain.setValueAtTime(gainLevel, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + duration);
        }, delay);
      } catch(e) {
        console.warn('Audio non disponible ou bloqué:', e);
      }
    }

    function playChime(kind) {
      if (!soundEnabled) return;
      if (kind === 'new_order') {
        playTone(523.25, 'sine', 0.2, 0, 0.16);
        playTone(659.25, 'sine', 0.28, 120, 0.18);
      } else if (kind === 'bell') {
        playTone(880, 'triangle', 0.8, 0, 0.4);
        playTone(1760, 'sine', 0.6, 20, 0.15);
      } else if (kind === 'urgent') {
        playTone(440, 'sawtooth', 0.15, 0, 0.15);
        playTone(880, 'sawtooth', 0.2, 160, 0.2);
      }
    }

    function toggleSound() {
      soundEnabled = !soundEnabled;
      localStorage.setItem('kds_sound_enabled', soundEnabled);
      updateSoundUI();
      if (soundEnabled) playChime('new_order');
    }

    function updateSoundUI() {
      const icon = document.getElementById('sound-icon');
      const label = document.getElementById('sound-label');
      if (soundEnabled) {
        icon.innerHTML = SVG_SOUND_ON;
        label.innerText = 'SON ACTIF';
      } else {
        icon.innerHTML = SVG_SOUND_OFF;
        label.innerText = 'MUET';
      }
    }
    updateSoundUI();

    function toggleFullScreen() {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      } else {
        if (document.exitFullscreen) document.exitFullscreen();
      }
    }

    // GESTION DES ONGLETS DE POSTES
    function setStation(station) {
      currentStation = station;
      const stations = ['all', 'prep', 'oven', 'ready'];
      stations.forEach(s => {
        const btn = document.getElementById(`tab-${s}`);
        if (btn) {
          if (s === station) {
            btn.className = 'tab-btn active px-3.5 py-2 rounded-[2px] font-display text-sm flex items-center gap-2 cursor-pointer';
          } else {
            btn.className = 'tab-btn inactive px-3.5 py-2 rounded-[2px] font-display text-sm flex items-center gap-2 cursor-pointer';
          }
        }
      });

      document.getElementById('view-all').style.display = (station === 'all') ? 'flex' : 'none';
      document.getElementById('view-single-station').style.display = (['prep', 'oven', 'ready'].includes(station)) ? 'flex' : 'none';

      if (['prep', 'oven', 'ready'].includes(station)) {
        updateSingleStationHeader(station);
      }

      renderKDS();
    }

    function updateSingleStationHeader(station) {
      const titles = {
        prep: { title: 'POSTE 1 : GARNITURE, ÉTIRAGE & TOPPINGS', desc: 'Focus pâtons, sauces de base et suppléments gourmet' },
        oven: { title: 'POSTE 2 : FOUR À PIZZA & CUISSON DIRECTE', desc: 'Surveillance de la cuisson napolitaine (délai conseillé: 90s - 3 min)' },
        ready: { title: 'POSTE 3 : COMPTOIR, CONTRÔLE & REMISE', desc: 'Vérification des accompagnements, boissons fraîches et emballage' }
      };
      const info = titles[station] || { title: 'POSTE CUISINE', desc: '' };
      document.getElementById('single-station-title').innerText = info.title;
      document.getElementById('single-station-desc').innerText = info.desc;
    }

    let kdsTenantConfig = { modules: { kioskSendUnpaidToKitchen: false, kdsAllowCancelFromKitchen: true, kdsAllowPausePriority: true, kdsEnableSoundAlerts: true } };

    function isOrderAllowedOnKds(o) {
      if (!o || !o.id) return false;
      if (o._kdsCancelledAlert) return true;
      if (o.status === 'cancelled' || o.lifecycle_status === 'CANCELLED') return false;
      if (o.lifecycle_status === 'AWAITING_PAYMENT' || o.kds_stage === 'awaiting_payment') {
        return Boolean(kdsTenantConfig?.modules?.kioskSendUnpaidToKitchen);
      }
      return true;
    }

    let kdsSessionReady = false;
    let kdsPairingAttempted = false;
    function openKdsPairModal() {
      let el = document.getElementById('kds-device-pair-modal');
      if (!el) {
        el = document.createElement('div');
        el.id = 'kds-device-pair-modal';
        el.style.cssText = 'position:fixed;inset:0;background:rgba(28,25,23,0.88);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px;font-family:Inter,-apple-system,sans-serif;';
        el.innerHTML = `
          <div style="background:#FFFFFF;color:#1C1917;border:1px solid rgba(28,25,23,0.12);border-radius:18px;max-width:420px;width:100%;padding:26px;box-shadow:0 24px 60px rgba(0,0,0,0.35);">
            <h3 style="margin:0 0 6px;font-size:20px;font-weight:600;">Appairage Écran Cuisine KDS</h3>
            <p style="margin:0 0 16px;font-size:13px;color:#57534E;line-height:1.5;">
              Cet établissement est protégé. Saisissez le code d'appairage à 6 chiffres généré dans <strong>WordPress / Applications &amp; Écrans</strong> (ou la clé établissement).
            </p>
            <form id="kds-pair-form" style="display:flex;flex-direction:column;gap:12px;">
              <input id="kds-pair-input" type="password" required autocomplete="off" placeholder="Code 6 chiffres ou PH-XXXX-XXXX" style="padding:11px 13px;border-radius:10px;border:1px solid rgba(28,25,23,0.18);background:#FFFFFF;font-family:monospace;font-size:14px;outline:none;">
              <div id="kds-pair-err" style="display:none;background:#FEF2F2;border:1px solid #FECACA;color:#991B1B;border-radius:10px;padding:9px 12px;font-size:12px;"></div>
              <button type="submit" id="kds-pair-btn" style="padding:12px;border-radius:10px;border:none;background:#B91C1C;color:#FFFFFF;font-size:14px;font-weight:600;cursor:pointer;">Appairer cet écran KDS</button>
            </form>
          </div>
        `;
        document.body.appendChild(el);
        document.getElementById('kds-pair-form').addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const err = document.getElementById('kds-pair-err');
          const btn = document.getElementById('kds-pair-btn');
          const val = (document.getElementById('kds-pair-input')?.value || '').trim();
          err.style.display = 'none';
          btn.disabled = true;
          btn.textContent = 'Vérification...';
          try {
            const isCode = /^\d{6}$/.test(val.replace(/\s+/g, ''));
            const payload = isCode
              ? { pairing_code: val.replace(/\s+/g, ''), role: 'kds', staff_name: 'Cuisine KDS' }
              : { license_key: val, role: 'kds', staff_name: 'Cuisine KDS' };
            const res = await fetch('/api/devices/pair', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload)
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.authenticated) throw new Error(data.error || 'Code refusé.');
            kdsSessionReady = true;
            el.style.display = 'none';
            if (typeof socket !== 'undefined' && socket) { socket.disconnect(); socket.connect(); }
            fetchOrders();
          } catch (ex) {
            err.textContent = ex.message || 'Échec appairage.';
            err.style.display = 'block';
          } finally {
            btn.disabled = false;
            btn.textContent = 'Appairer cet écran KDS';
          }
        });
      }
      el.style.display = 'flex';
    }

    async function ensureKdsSession(force = false) {
      if (kdsSessionReady && !force) return true;
      try {
        if (!kdsPairingAttempted) {
          kdsPairingAttempted = true;
          const up = new URLSearchParams(window.location.search);
          const pTok = (up.get('pair') || '').trim();
          if (pTok) {
            const pRes = await fetch('/api/devices/pair', {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ pair_token: pTok, role: 'kds', staff_name: 'Cuisine KDS' })
            });
            up.delete('pair');
            const qs = up.toString();
            window.history.replaceState({}, '', window.location.pathname + (qs ? '?' + qs : ''));
            if (pRes.ok) {
              kdsSessionReady = true;
              if (typeof socket !== 'undefined' && socket) { socket.disconnect(); socket.connect(); }
              return true;
            }
          }
        }
        const res = await fetch('/api/pos/session', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ staff_name: 'Cuisine KDS' })
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.authenticated) {
          kdsSessionReady = true;
          return true;
        }
        if (data.pairingRequired) {
          openKdsPairModal();
          return false;
        }
      } catch (e) {}
      return false;
    }

    async function kdsFetch(url, options = {}) {
      await ensureKdsSession(false);
      const opts = { ...options, credentials: 'same-origin' };
      let res = await fetch(url, opts);
      if (res.status === 401) {
        const refreshed = await ensureKdsSession(true);
        if (refreshed) {
          res = await fetch(url, opts);
        }
      }
      return res;
    }

    // RÉCUPÉRATION INITIALE DES COMMANDES
    async function fetchOrders() {
      try {
        const res = await kdsFetch('/api/orders?module=kds');
        if (!res.ok) return;
        const raw = await res.json();
        const fresh = (Array.isArray(raw) ? raw : []).filter(isOrderAllowedOnKds);
        // Conserver les alertes d'annulation en cours d'acquittement
        const activeAlerts = orders.filter(o => o._kdsCancelledAlert);
        orders = [...activeAlerts, ...fresh.filter(f => !activeAlerts.some(a => Number(a.id) === Number(f.id)))];
        renderKDS();
      } catch (err) {
        console.error('Erreur chargement commandes:', err);
      }
    }

    // RENDU DES TICKETS SUR TOUS LES ÉCRANS
    function renderKDS() {
      const now = new Date();

      let countPrep = 0;
      let countOven = 0;
      let countReady = 0;

      orders.forEach(o => {
        const stage = o.kds_stage || 'prep';
        if (stage === 'prep') countPrep++;
        else if (stage === 'oven') countOven++;
        else if (stage === 'ready') countReady++;
      });

      document.getElementById('badge-all').innerText = orders.length;
      document.getElementById('badge-prep').innerText = countPrep;
      document.getElementById('badge-oven').innerText = countOven;
      document.getElementById('badge-ready').innerText = countReady;
      document.getElementById('col-count-prep').innerText = countPrep;
      document.getElementById('col-count-oven').innerText = countOven;
      document.getElementById('col-count-ready').innerText = countReady;

      const colPrep = document.getElementById('col-cards-prep');
      const colOven = document.getElementById('col-cards-oven');
      const colReady = document.getElementById('col-cards-ready');

      colPrep.innerHTML = '';
      colOven.innerHTML = '';
      colReady.innerHTML = '';

      const singleGrid = document.getElementById('single-station-grid');
      singleGrid.innerHTML = '';

      // Tri intelligent : alertes annulées & Prioritaires (Rush) en tête, puis ASAP, puis programmées, puis en pause en fin
      const sortedOrders = [...orders].sort((a, b) => {
        if (a._kdsCancelledAlert && !b._kdsCancelledAlert) return -1;
        if (!a._kdsCancelledAlert && b._kdsCancelledAlert) return 1;
        if (a.is_priority && !b.is_priority) return -1;
        if (!a.is_priority && b.is_priority) return 1;
        if (a.is_paused && !b.is_paused) return 1;
        if (!a.is_paused && b.is_paused) return -1;
        const slotA = getOrderScheduledSlot(a);
        const slotB = getOrderScheduledSlot(b);
        if (!slotA && slotB) return -1;
        if (slotA && !slotB) return 1;
        if (slotA && slotB && slotA !== slotB) return slotA.localeCompare(slotB);
        return new Date(a.date_created) - new Date(b.date_created);
      });

      sortedOrders.forEach(o => {
        const stage = o.kds_stage || 'prep';
        if (kitchenStationFilter !== 'all' && !orderMatchesKitchenStation(o, kitchenStationFilter)) return;
        const cardHtml = generateCardHTML(o, now, stage);
        if (!cardHtml) return;

        if (stage === 'prep') colPrep.innerHTML += cardHtml;
        else if (stage === 'oven') colOven.innerHTML += cardHtml;
        else if (stage === 'ready') colReady.innerHTML += cardHtml;

        if (currentStation === stage) {
          singleGrid.innerHTML += cardHtml;
        }
      });

      if (['prep', 'oven', 'ready'].includes(currentStation)) {
        const currentCount = (currentStation === 'prep' ? countPrep : (currentStation === 'oven' ? countOven : countReady));
        document.getElementById('single-station-count').innerText = `${currentCount} COMMANDE(S)`;
      }

      renderAllDayCounter();
    }

    function toggleAllDaySidebar() {
      allDaySidebarOpen = !allDaySidebarOpen;
      const sb = document.getElementById('kds-allday-sidebar');
      if (sb) sb.classList.toggle('hidden', !allDaySidebarOpen);
    }

    function setKitchenStationFilter(st) {
      kitchenStationFilter = st;
      document.querySelectorAll('#kds-station-filters .kstation-btn').forEach(btn => {
        const active = btn.dataset.kstation === st;
        btn.className = active
          ? 'kstation-btn bg-[#FFFFFF] text-[#111111] border-2 border-[#FFFFFF] font-mono-num text-[11px] font-black px-2.5 py-1 rounded-[3px] uppercase cursor-pointer'
          : 'kstation-btn bg-[#1A1A1A] text-[#D4D4D8] border-2 border-[#333333] hover:border-[#F2B705] font-mono-num text-[11px] font-extrabold px-2.5 py-1 rounded-[3px] uppercase cursor-pointer';
      });
      renderKDS();
    }

    function classifyItemKitchenStation(item) {
      if (isItemSkipOven(item)) return 'cold';
      const n = String(item?.name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      if (/(frite|tenders|wings|mozza|stick|nugget|onion|jalapeno|box|tapas|potatoes|cheddar fries)/i.test(n)) {
        return 'fryer';
      }
      if (/(tiramisu|sundae|milkshake|glace|coca|oasis|ice tea|sprite|fanta|eau|san pellegrino|perrier|boisson|sauce )/i.test(n)) {
        return 'cold';
      }
      return 'hot';
    }

    function orderMatchesKitchenStation(order, st) {
      if (st === 'all') return true;
      const items = Array.isArray(order?.line_items) ? order.line_items : [];
      return items.some(item => {
        if (classifyItemKitchenStation(item) === st) return true;
        const opts = extractItemOptions(item);
        if (st === 'fryer' && opts.menu_side) return true;
        if (st === 'cold' && opts.menu_drink) return true;
        return false;
      });
    }

    function renderAllDayCounter() {
      const doughBadge = document.getElementById('all-day-dough');
      const totalBadge = document.getElementById('all-day-total-badge');
      const sidebarBody = document.getElementById('kds-allday-sidebar-body');

      const buckets = { hot: {}, fryer: {}, cold: {} };
      let totalDoughBalls = 0;
      let totalItemsCount = 0;

      const addCount = (bucket, name, qty) => {
        const clean = String(name || '').trim();
        if (!clean) return;
        buckets[bucket][clean] = (buckets[bucket][clean] || 0) + qty;
        totalItemsCount += qty;
      };

      orders.filter(o => {
        const s = o.kds_stage || 'prep';
        return s === 'prep' || s === 'oven';
      }).forEach(o => {
        (o.line_items || []).forEach(item => {
          const qty = Number(item.quantity) || 1;
          const st = classifyItemKitchenStation(item);
          addCount(st, item.name, qty);
          if (st === 'hot') totalDoughBalls += qty;
          const opts = extractItemOptions(item);
          if (opts.menu_side) addCount('fryer', opts.menu_side, qty);
          if (opts.menu_drink) addCount('cold', opts.menu_drink, qty);
        });
      });

      if (doughBadge) doughBadge.innerText = `${totalDoughBalls} pâton${totalDoughBalls > 1 ? 's' : ''} en cours`;
      if (totalBadge) totalBadge.innerText = String(totalItemsCount);

      if (sidebarBody) {
        const sections = [
          { key: 'hot', title: '🔥 FOUR / CHAUD', accent: 'text-[#FB923C] border-[#EA580C]' },
          { key: 'fryer', title: '🍟 FRITEUSE / SIDES', accent: 'text-[#FDE047] border-[#F59E0B]' },
          { key: 'cold', title: '🥤 BAR / FROID', accent: 'text-[#38BDF8] border-[#0284C7]' }
        ].filter(sec => kitchenStationFilter === 'all' || kitchenStationFilter === sec.key);

        let html = '';
        sections.forEach(sec => {
          const entries = Object.entries(buckets[sec.key]).sort((a, b) => b[1] - a[1]);
          if (!entries.length) return;
          html += `
            <div class="space-y-1.5">
              <div class="font-mono-num text-[11px] font-black uppercase tracking-wider pb-1 border-b ${sec.accent}">${sec.title}</div>
              ${entries.map(([name, qty]) => `
                <div class="flex items-center justify-between gap-2 bg-[#1A1A1A] border border-[#2E2E2E] rounded-[3px] px-2.5 py-2">
                  <span class="font-body text-sm font-extrabold text-[#FFFFFF] leading-tight truncate">${escapeKdsHtml(name)}</span>
                  <span class="font-mono-num text-base font-black bg-[#D92323] text-[#FFFFFF] px-2 py-0.5 rounded-[2px] shrink-0">${qty}×</span>
                </div>
              `).join('')}
            </div>
          `;
        });
        sidebarBody.innerHTML = html || '<div class="font-mono-num text-xs text-[#737373] text-center py-8 uppercase">Aucun article en attente de production.</div>';
      }
    }

    function isItemSkipOven(item) {
      if (!item) return false;
      const isTruthy = (v) => v === true || v === 'true' || v === 1 || v === '1' || v === 'yes';
      if (isTruthy(item.skip_oven)) return true;
      if (Array.isArray(item.meta_data)) {
        return item.meta_data.some(
          (m) => (m.key === 'skip_oven' || m.key === '_skip_oven') && isTruthy(m.value)
        );
      }
      return false;
    }

    const __kdsEntityDecoder = document.createElement('textarea');
    function decodeKdsEntities(str) {
      __kdsEntityDecoder.innerHTML = String(str || '');
      return __kdsEntityDecoder.value;
    }

    function escapeKdsHtml(str) {
      return decodeKdsEntities(str).replace(/[&<>"']/g, (ch) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[ch]));
    }

    function splitKdsList(val) {
      if (Array.isArray(val)) return val.map(v => String(v || '').trim()).filter(Boolean);
      return String(val || '').split(',').map(v => v.trim()).filter(Boolean);
    }

    function extractItemOptions(item) {
      const skip = isItemSkipOven(item);
      const ko = item?.kds_options || {};
      const opts = {
        size: ko.size || item?.size || '',
        crust: ko.crust || item?.crust || '',
        base: ko.base || item?.base || '',
        cooking: ko.cooking || item?.cooking || '',
        menu_tier: ko.menu_tier || item?.menu_tier || '',
        menu_side: ko.menu_side || item?.menu_side || '',
        menu_drink: ko.menu_drink || item?.menu_drink || '',
        flavor: ko.flavor || item?.flavor || '',
        chantilly: ko.chantilly || item?.chantilly || '',
        removals: Array.isArray(ko.removals) ? [...ko.removals] : splitKdsList(item?.removals),
        extras: Array.isArray(ko.extras) ? [...ko.extras] : splitKdsList(item?.extras),
        note: ko.note || item?.note || '',
        included_sauce: ko.included_sauce || item?.included_sauce || '',
        bundle_name: ko.bundle_name || item?.bundle_name || ''
      };

      const pushUnique = (arr, list) => {
        list.forEach(v => {
          if (v && !arr.includes(v)) arr.push(v);
        });
      };

      (item?.meta_data || []).forEach(m => {
        const key = String(m?.key || '').trim();
        const val = String(m?.value ?? '').trim();
        if (!key || !val || key.startsWith('_')) return;
        const k = key.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

        if (!skip && (k === 'format' || k === 'taille' || k === 'size')) {
          if (!opts.size) opts.size = val;
        } else if (!skip && (k === 'pate' || k === 'crust')) {
          if (!opts.crust) opts.crust = val;
        } else if (!skip && k === 'base') {
          if (!opts.base) opts.base = val;
        } else if (!skip && (k === 'cuisson' || k === 'cooking')) {
          if (!opts.cooking) opts.cooking = val;
        } else if (!skip && (k === 'menu' || k === 'menu_tier')) {
          if (!opts.menu_tier) opts.menu_tier = val;
        } else if (!skip && (k === 'accompagnement' || k === 'menu_side')) {
          if (!opts.menu_side) opts.menu_side = val;
        } else if (!skip && (k === 'boisson' || k === 'menu_drink')) {
          if (!opts.menu_drink) opts.menu_drink = val;
        } else if (k === 'parfum' || k === 'nappage' || k === 'flavor') {
          if (!opts.flavor) opts.flavor = val;
        } else if (k === 'chantilly') {
          if (!opts.chantilly) opts.chantilly = val;
        } else if (!skip && (k === 'retraits' || k === 'retrait' || k === 'sans')) {
          pushUnique(opts.removals, splitKdsList(val));
        } else if (k === 'extras' || k === 'extra' || k === 'supplements' || k === 'sauce') {
          pushUnique(opts.extras, splitKdsList(val));
        } else if (!skip && (k === 'note' || k === 'notes' || k === 'instructions')) {
          if (!opts.note) opts.note = val;
        } else if (k === 'sauce incluse' || k === 'sauces incluses' || k === 'included_sauce') {
          if (!opts.included_sauce) opts.included_sauce = val;
        } else if (k === 'formule' || k === 'bundle' || k === 'bundle_name') {
          if (!opts.bundle_name) opts.bundle_name = val;
        }
      });

      if (skip) {
        opts.size = '';
        opts.crust = '';
        opts.base = '';
        opts.cooking = '';
        opts.menu_tier = '';
        opts.menu_side = '';
        opts.menu_drink = '';
        opts.removals = [];
        opts.note = '';
      }
      return opts;
    }

    function formatSizeCrustLabel(size, crust) {
      const s = String(size || '').replace(/^(Classique|Grande|Méga)\s+/i, '').trim() || size;
      const c = String(crust || '').replace(/^Pâte\s+/i, '').replace(/\s+Fromage$/i, '').trim();
      if (s && c) return `${s} • ${c}`.toUpperCase();
      if (s) return s.toUpperCase();
      if (c) return c.toUpperCase();
      return '';
    }

    function getTimerLevel(diffMinutes) {
      if (diffMinutes >= 15) return 'red';
      if (diffMinutes >= 8) return 'orange';
      return 'green';
    }

    function getTimerClass(diffMinutes) {
      const lvl = getTimerLevel(diffMinutes);
      if (lvl === 'red') return 'bg-[#DC2626] text-[#FFFFFF] border-[#FFFFFF] font-black';
      if (lvl === 'orange') return 'bg-[#EA580C] text-[#FFFFFF] border-[#FFFFFF] font-black';
      return 'bg-[#16A34A] text-[#FFFFFF] border-[#FFFFFF] font-extrabold';
    }

    function getCardTimerClasses(diffMinutes) {
      const lvl = getTimerLevel(diffMinutes);
      if (lvl === 'red') return 'timer-red urgent ph-kds-urgent-pulse';
      if (lvl === 'orange') return 'timer-orange';
      return 'timer-green';
    }

    // GÉNÉRATEUR DU HTML D'UN TICKET HAUTE LISIBILITÉ À 2 MÈTRES
    function generateCardHTML(order, now, stage) {
      const createdDate = new Date(order.date_created);
      const diffMs = Math.max(0, now - createdDate);
      const diffMinutes = Math.floor(diffMs / 60000);
      const diffSeconds = Math.floor((diffMs % 60000) / 1000);
      const timeFormatted = `${String(diffMinutes).padStart(2, '0')}:${String(diffSeconds).padStart(2, '0')}`;

      const cardTimerClasses = getCardTimerClasses(diffMinutes);
      const timerBadgeClass = getTimerClass(diffMinutes);
      const timerStatusTag = diffMinutes >= 15 ? '🔥 RETARD' : (diffMinutes >= 8 ? '⏱ ATTENTION' : '✓ À L\'HEURE');

      // Badges de canal colorés : TABLE / BORNE / SITE / EMPORTER / POS
      const serviceRaw = (order.billing?.last_name || '').replace(/[\[\]]/g, '').trim();
      const tableMeta = (order.meta_data || []).find(m => m && (m.key === '_table_number' || m.key === 'Table'));
      const bipMeta = (order.meta_data || []).find(m => m && (m.key === '_bipper_number' || m.key === 'Bipeur' || m.key === 'Bipper'));
      const tableNum = order.table_number
        || (tableMeta ? String(tableMeta.value || '').replace(/^TABLE\s*/i, '').trim() : '')
        || (/^TABLE\s+(\S+)/i.test(serviceRaw) ? serviceRaw.match(/^TABLE\s+(\S+)/i)[1] : '');
      const rawBip = String(order.bipper_number || (bipMeta ? bipMeta.value : '') || '').replace(/^#/, '').trim();
      const bipNum = (rawBip && (!tableNum || rawBip !== tableNum || !String(order.order_channel || '').toLowerCase().startsWith('table'))) ? rawBip : '';
      const buzzerBadge = bipNum
        ? `<span class="bg-[#FEF3C7] text-[#111111] border-2 border-[#111111] font-mono-num text-xs px-2.5 py-0.5 rounded-sm font-black uppercase shadow-sm">🔔 BIPEUR #${escapeKdsHtml(bipNum)}${order.buzzer_rang_at ? ' ✓' : ''}</span>`
        : '';
      const chRaw = String(order.order_channel || '').toLowerCase();
      const isTakeout = !tableNum && serviceRaw.toLowerCase().includes('emporter');
      let channelBadge = '';
      if (tableNum) {
        channelBadge = `<span class="bg-[#F2B705] text-[#111111] border-2 border-[#111111] font-mono-num text-xs px-2.5 py-0.5 rounded-sm font-black uppercase shadow-sm">🍽️ TABLE ${escapeKdsHtml(tableNum)}</span>`;
      } else if (chRaw.includes('borne') || chRaw.includes('kiosk')) {
        const kioskLbl = (order.billing && order.billing.first_name && order.billing.first_name.trim() && order.billing.first_name.trim().toLowerCase() !== 'client borne')
          ? order.billing.first_name.trim()
          : 'BORNE';
        channelBadge = `<span class="bg-[#7C3AED] text-[#FFFFFF] border border-[#FFFFFF]/40 font-mono-num text-[11px] px-2.5 py-0.5 rounded-sm font-black uppercase">${escapeKdsHtml(kioskLbl)}</span>`;
      } else if (chRaw.includes('pos')) {
        channelBadge = `<span class="bg-[#059669] text-[#FFFFFF] border border-[#FFFFFF]/40 font-mono-num text-[11px] px-2.5 py-0.5 rounded-sm font-black uppercase">💳 POS</span>`;
      } else {
        channelBadge = `<span class="bg-[#2563EB] text-[#FFFFFF] border border-[#FFFFFF]/40 font-mono-num text-[11px] px-2.5 py-0.5 rounded-sm font-black uppercase">🌐 SITE</span>`;
      }
      const modePill = !tableNum
        ? (isTakeout
          ? `<span class="bg-[#111111] text-[#FFFFFF] font-mono-num text-[10px] px-2 py-0.5 rounded-sm font-black uppercase">🛍️ EMPORTER</span>`
          : `<span class="bg-[#FFFFFF] text-[#111111] border border-[#111111] font-mono-num text-[10px] px-2 py-0.5 rounded-sm font-black uppercase">${escapeKdsHtml(serviceRaw || 'SUR PLACE').toUpperCase()}</span>`)
        : '';
      const serviceBadge = `<span class="inline-flex items-center gap-1.5 flex-wrap">${channelBadge}${modePill}</span>`;

      const prepItems = [];
      const counterItems = [];

      (order.line_items || []).forEach((item, idx) => {
        if (kitchenStationFilter !== 'all') {
          const st = classifyItemKitchenStation(item);
          const opts = extractItemOptions(item);
          const matchDirect = st === kitchenStationFilter;
          const matchSide = kitchenStationFilter === 'fryer' && Boolean(opts.menu_side);
          const matchDrink = kitchenStationFilter === 'cold' && Boolean(opts.menu_drink);
          if (!matchDirect && !matchSide && !matchDrink) return;
        }
        const entry = { item, idx };
        if (isItemSkipOven(item)) counterItems.push(entry);
        else prepItems.push(entry);
      });

      const isMixedOrder = prepItems.length > 0 && counterItems.length > 0;

      // Rendu Articles Préparation / Four (Hiérarchie 2 mètres : Plats gras géants, pilules rouges SANS, pilules vertes +, Fiche Recette évidente)
      const pizzasHtml = prepItems.map(({ item, idx }) => {
        const opts = extractItemOptions(item);
        const sizeCrustBadge = formatSizeCrustLabel(opts.size, opts.crust);
        const menuBadgeText = opts.menu_tier || opts.bundle_name;
        const hasMenuSub = Boolean(opts.menu_side || opts.menu_drink);

        const menuSubHtml = hasMenuSub ? `
          <div class="mt-2 ml-1 pl-3 border-l-4 border-[#111111] bg-[#F6F3EC] py-1.5 pr-2 rounded-r-[3px] space-y-1 font-mono-num text-xs">
            ${opts.menu_side ? `<div class="font-extrabold text-[#111111]"><span class="text-[#525252]">↳ ACCOMPAGNEMENT :</span> ${escapeKdsHtml(opts.menu_side)}</div>` : ''}
            ${opts.menu_drink ? `<div class="font-extrabold text-[#111111]"><span class="text-[#525252]">↳ BOISSON (COMPTOIR) :</span> ${escapeKdsHtml(opts.menu_drink)}</div>` : ''}
            ${opts.included_sauce ? `<div class="font-bold text-[#111111]"><span class="text-[#525252]">↳ SAUCES :</span> ${escapeKdsHtml(opts.included_sauce)}</div>` : ''}
          </div>
        ` : '';

        const cookingHtml = opts.cooking
          ? `<span class="px-2.5 py-0.5 rounded-full bg-[#F2B705] text-[#111111] border border-[#111111] font-black uppercase">🔥 CUISSON: ${escapeKdsHtml(opts.cooking)}</span>`
          : '';

        const removalsHtml = opts.removals.length
          ? `<div class="mt-2 flex flex-wrap gap-1.5">${opts.removals.map(r => `<span class="bg-[#DC2626] text-[#FFFFFF] border-2 border-[#7F1D1D] px-3 py-0.5 rounded-full font-mono-num text-xs sm:text-sm font-black uppercase tracking-wide shadow-sm">✕ ${escapeKdsHtml(r.toUpperCase().startsWith('SANS') ? r : ('SANS ' + r))}</span>`).join('')}</div>`
          : '';

        const extrasHtml = opts.extras.length
          ? `<div class="mt-2 flex flex-wrap gap-1.5">${opts.extras.map(ex => `<span class="bg-[#16A34A] text-[#FFFFFF] border-2 border-[#14532D] px-3 py-0.5 rounded-full font-mono-num text-xs sm:text-sm font-black uppercase tracking-wide shadow-sm">+ ${escapeKdsHtml(ex)}</span>`).join('')}</div>`
          : '';

        const sauceHtml = (!hasMenuSub && opts.included_sauce)
          ? `<div class="mt-2 flex flex-wrap gap-1.5"><span class="bg-[#F6F3EC] text-[#111111] border border-[#111111] px-2.5 py-0.5 rounded-full font-mono-num text-xs font-extrabold uppercase">SAUCES: ${escapeKdsHtml(opts.included_sauce)}</span></div>`
          : '';

        const noteHtml = opts.note
          ? `<div class="mt-2"><span class="inline-block bg-[#111111] text-[#F2B705] px-2.5 py-1 rounded-[3px] font-mono-num text-xs font-extrabold uppercase">NOTE: ${escapeKdsHtml(opts.note)}</span></div>`
          : '';

        const lineChecked = kdsCheckedLines.has(`${order.id}_${idx}`);
        return `
          <div class="py-3 border-b-2 border-dashed border-[#D4CFC4] last:border-b-0 transition ${lineChecked ? 'opacity-45 bg-[#ECFDF5] rounded px-2 -mx-2' : ''}">
            <div class="flex items-start justify-between gap-2">
              <button type="button" data-kds-act="toggle-line" data-oid="${order.id}" data-idx="${idx}" class="min-w-0 flex-1 text-left flex items-start gap-2.5 cursor-pointer group">
                <span class="mt-1 w-6 h-6 rounded border-2 flex items-center justify-center shrink-0 font-black text-xs ${lineChecked ? 'bg-[#16A34A] border-[#16A34A] text-[#FFFFFF]' : 'bg-[#FFFFFF] border-[#111111] text-transparent group-hover:border-[#16A34A]'}">✓</span>
                <div class="font-display text-2xl sm:text-[26px] text-[#111111] leading-tight ${lineChecked ? 'line-through' : ''}">
                  <span class="font-mono-num font-black text-[#DC2626] mr-1">${item.quantity}x</span>${escapeKdsHtml(item.name)}
                </div>
              </button>
              <div class="flex flex-col items-end gap-1 shrink-0">
                <button type="button" data-kds-act="open-recipe" data-oid="${order.id}" data-idx="${idx}" title="Ouvrir la Fiche Recette Express" class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#FEF3C7] hover:bg-[#F2B705] text-[#111111] border-2 border-[#111111] font-mono-num text-[11px] font-black uppercase cursor-pointer shadow-[2px_2px_0px_#111111]">
                  <span>📖</span><span>Fiche</span>
                </button>
                ${menuBadgeText ? `<span class="bg-[#111111] text-[#F2B705] border border-[#111111] font-mono-num text-[10px] font-extrabold px-2 py-0.5 rounded-[2px] uppercase">${escapeKdsHtml(menuBadgeText)}</span>` : ''}
              </div>
            </div>

            ${(sizeCrustBadge || opts.base || cookingHtml) ? `
              <div class="flex flex-wrap gap-1.5 mt-2 font-mono-num text-xs">
                ${sizeCrustBadge ? `<span class="px-2.5 py-0.5 rounded-[3px] bg-[#111111] text-[#FFFFFF] font-extrabold uppercase">${escapeKdsHtml(sizeCrustBadge)}</span>` : ''}
                ${opts.base ? `<span class="px-2.5 py-0.5 rounded-[3px] bg-[#F6F3EC] text-[#111111] border border-[#111111] font-extrabold uppercase">BASE: ${escapeKdsHtml(opts.base)}</span>` : ''}
                ${cookingHtml}
              </div>
            ` : ''}

            ${menuSubHtml}
            ${removalsHtml}
            ${extrasHtml}
            ${sauceHtml}
            ${noteHtml}
          </div>
        `;
      }).join('');

      // Rendu Comptoir (Boissons, Desserts froids & Sauces skip_oven)
      const upsellHtml = counterItems.length > 0 ? `
        <div class="mt-3 pt-2.5 border-t-2 border-dashed border-[#111111] bg-[#F6F3EC] p-2.5 rounded-[3px]">
          <div class="text-[10px] font-mono-num uppercase text-[#525252] font-extrabold mb-1 tracking-wider">
            COMPTOIR // BOISSONS, DESSERTS &amp; SAUCES
          </div>
          ${counterItems.map(({ item, idx }) => {
            const opts = extractItemOptions(item);
            const showComptoirBadge = isMixedOrder && (stage === 'prep' || stage === 'oven');
            return `
            <div class="flex items-center justify-between text-sm py-1 font-mono-num gap-2">
              <button type="button" data-kds-act="open-recipe" data-oid="${order.id}" data-idx="${idx}" title="Voir la fiche recette express" class="text-left text-[#111111] font-extrabold hover:underline cursor-pointer flex items-center gap-1.5 min-w-0">
                <span>
                  <span class="text-[#DC2626] font-black">${item.quantity}x</span> ${escapeKdsHtml(item.name)}
                  ${opts.flavor ? `<span class="ml-1 text-[10px] text-[#525252]">(${escapeKdsHtml(opts.flavor)}${opts.chantilly ? ' • ' + escapeKdsHtml(opts.chantilly) : ''})</span>` : ''}
                  ${opts.bundle_name ? `<span class="ml-1 bg-[#F2B705] text-[#111111] border border-[#111111] text-[9px] px-1.5 py-0.5 rounded-[2px] uppercase">${escapeKdsHtml(opts.bundle_name)}</span>` : ''}
                  ${showComptoirBadge ? '<span class="ml-1.5 inline-block bg-[#111111] text-[#FFFFFF] text-[10px] font-mono-num font-bold px-2 py-0.5 rounded-[2px] uppercase">COMPTOIR</span>' : ''}
                </span>
                <span class="px-1.5 py-0.5 rounded bg-[#FEF3C7] border border-[#111111] text-[10px] font-black shrink-0">📖</span>
              </button>
              <label class="flex items-center gap-1 text-[11px] text-[#111111] font-bold cursor-pointer shrink-0">
                <input type="checkbox" class="accent-[#111111] w-4 h-4"> Prêt
              </label>
            </div>
            `;
          }).join('')}
        </div>
      ` : '';

      // Zone Tactile Géante Pleine Largeur en bas du ticket + actions secondaires propres
      let primaryBtnHtml = '';
      let backBtnHtml = '';
      if (stage === 'prep') {
        primaryBtnHtml = `
          <button data-kds-act="change-stage" data-oid="${order.id}" data-stage="oven" class="w-full bg-[#EA580C] hover:bg-[#C2410C] text-[#FFFFFF] border-2 border-[#111111] shadow-[3px_3px_0px_#111111] font-display text-xl py-3.5 px-4 rounded-[4px] btn-action cursor-pointer uppercase tracking-wide flex items-center justify-center gap-2">
            <span>EN PRÉPARATION</span><span>➔</span><span>AU FOUR</span>
          </button>
        `;
      } else if (stage === 'oven') {
        backBtnHtml = `
          <button data-kds-act="change-stage" data-oid="${order.id}" data-stage="prep" class="bg-[#F6F3EC] hover:bg-[#E5E0D5] text-[#111111] border-2 border-[#111111] font-mono-num font-extrabold text-xs px-3 py-1.5 rounded-[3px] btn-action cursor-pointer" title="Retour Garniture">
            Retour Garniture
          </button>
        `;
        primaryBtnHtml = `
          <button data-kds-act="change-stage" data-oid="${order.id}" data-stage="ready" class="w-full bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] border-2 border-[#111111] shadow-[3px_3px_0px_#111111] font-display text-xl py-3.5 px-4 rounded-[4px] btn-action cursor-pointer uppercase tracking-wide flex items-center justify-center gap-2">
            <span>AU FOUR</span><span>➔</span><span>PRÊTE AU COMPTOIR</span>
          </button>
        `;
      } else if (stage === 'ready') {
        backBtnHtml = prepItems.length > 0 ? `
          <button data-kds-act="change-stage" data-oid="${order.id}" data-stage="oven" class="bg-[#F6F3EC] hover:bg-[#E5E0D5] text-[#111111] border-2 border-[#111111] font-mono-num font-extrabold text-xs px-3 py-1.5 rounded-[3px] btn-action cursor-pointer" title="Retour Four">
            Retour Four
          </button>
        ` : '';
        primaryBtnHtml = `
          <button data-kds-act="change-stage" data-oid="${order.id}" data-stage="completed" class="w-full bg-[#111111] hover:bg-[#262626] text-[#F2B705] border-2 border-[#111111] shadow-[3px_3px_0px_#111111] font-display text-xl py-3.5 px-4 rounded-[4px] btn-action cursor-pointer uppercase tracking-wide flex items-center justify-center gap-2">
            <span>✓ REMISE AU CLIENT</span>
          </button>
        `;
      }

      const scheduledSlot = getOrderScheduledSlot(order);
      const scheduledBadge = scheduledSlot
        ? `<span class="bg-[#7C3AED] text-[#FFFFFF] border-2 border-[#FFFFFF] font-mono-num text-[11px] px-2.5 py-0.5 rounded-full font-black uppercase shadow-sm">⏰ PROGRAMMÉE ${escapeKdsHtml(scheduledSlot)}</span>`
        : '';

      const isCancelledAlert = Boolean(order._kdsCancelledAlert);
      const isPriority = Boolean(order.is_priority);
      const isPaused = Boolean(order.is_paused);
      const isModified = Number(order.revision || 1) > 1 || Boolean(order.last_diff && order.last_diff.has_changes);

      const priorityBadge = isPriority
        ? `<span class="bg-[#DC2626] text-[#FFFFFF] border-2 border-[#FDE047] font-mono-num text-[11px] px-2.5 py-0.5 rounded-sm font-black uppercase animate-pulse">🔥 PRIORITAIRE RUSH</span>`
        : '';
      const pausedBadge = isPaused
        ? `<span class="bg-[#334155] text-[#FDE047] border border-[#FFFFFF] font-mono-num text-[11px] px-2.5 py-0.5 rounded-sm font-black uppercase">⏸ EN PAUSE</span>`
        : '';

      const cancelledBannerHtml = isCancelledAlert ? `
        <div class="bg-[#DC2626] text-[#FFFFFF] px-4 py-3 border-b-2 border-[#111111] flex items-center justify-between gap-2 animate-pulse">
          <div class="font-mono-num text-xs sm:text-sm font-black uppercase">
            🛑 COMMANDE ANNULÉE — STOPPER LA PRÉPARATION
            ${order.cancel_reason ? `<div class="text-[11px] font-bold opacity-95 mt-0.5">Motif : ${escapeKdsHtml(order.cancel_reason)}</div>` : ''}
          </div>
          <button type="button" data-kds-act="dismiss-cancelled" data-oid="${order.id}" class="px-3 py-1.5 rounded bg-[#FFFFFF] text-[#DC2626] font-mono-num text-xs font-black uppercase shrink-0 cursor-pointer border-2 border-[#111111]">
            ✓ Compris / Archiver
          </button>
        </div>
      ` : '';

      let modifiedBannerHtml = '';
      if (!isCancelledAlert && isModified) {
        const diff = order.last_diff || {};
        const addedHtml = (diff.added || []).map(a => `<span class="inline-block bg-[#16A34A] text-[#FFFFFF] px-2 py-0.5 rounded font-black">+ AJOUTÉ : ${a.quantity}x ${escapeKdsHtml(a.name)}</span>`).join(' ');
        const removedHtml = (diff.removed || []).map(r => `<span class="inline-block bg-[#DC2626] text-[#FFFFFF] px-2 py-0.5 rounded font-black line-through">✕ RETIRÉ : ${r.quantity}x ${escapeKdsHtml(r.name)}</span>`).join(' ');
        const changedHtml = (diff.changed || []).map(c => `<span class="inline-block bg-[#EA580C] text-[#FFFFFF] px-2 py-0.5 rounded font-black">↻ ${escapeKdsHtml(c.name)} : ${c.from} vers ${c.to}</span>`).join(' ');
        modifiedBannerHtml = `
          <div class="bg-[#FEF08A] text-[#111111] px-4 py-2.5 border-b-2 border-[#111111] space-y-1.5 font-mono-num text-xs">
            <div class="font-black uppercase flex items-center justify-between gap-2">
              <span>⚠️ MODIFIÉ EN CAISSE (v${Number(order.revision || 2)})</span>
              <span class="text-[10px] font-bold">${escapeKdsHtml(diff.modified_by || 'POS')}</span>
            </div>
            ${(addedHtml || removedHtml || changedHtml) ? `<div class="flex flex-wrap gap-1.5 text-[11px]">${addedHtml}${removedHtml}${changedHtml}</div>` : '<div class="text-[11px] font-bold">Options, notes ou mode de service mis à jour</div>'}
          </div>
        `;
      }

      const allowPausePrio = kdsTenantConfig?.modules?.kdsAllowPausePriority !== false;
      const allowCancel = kdsTenantConfig?.modules?.kdsAllowCancelFromKitchen !== false;
      const extraCardCls = isCancelledAlert
        ? 'ring-4 ring-[#DC2626] opacity-90'
        : (isPriority ? 'ring-4 ring-[#F59E0B] shadow-[0_0_24px_rgba(245,158,11,0.35)]' : (isPaused ? 'opacity-70 grayscale-[0.25]' : ''));

      return `
        <div id="card-${order.id}" data-order-id="${order.id}" class="kds-card flex flex-col ${cardTimerClasses} ${extraCardCls}">
          ${cancelledBannerHtml}
          ${modifiedBannerHtml}
          <!-- Bandeau d'En-tête Chronomètre Intelligent (Vert <8m / Orange 8-15m / Rouge pulsant >15m) -->
          <div class="kds-header-band px-4 py-3 flex justify-between items-start gap-2 border-b-2 border-[#111111]">
            <div class="min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="font-mono-num font-black text-3xl leading-none">#${order.id}</span>
                ${serviceBadge}
                ${buzzerBadge}
                ${scheduledBadge}
                ${priorityBadge}
                ${pausedBadge}
              </div>
              <p class="font-mono-num text-xs mt-1.5 font-extrabold opacity-95 truncate">
                CLIENT : <strong class="underline decoration-white/50">${escapeKdsHtml(order.billing?.first_name || 'Client Borne')}</strong>
              </p>
            </div>

            <div class="text-right shrink-0 flex flex-col items-end gap-1">
              <span data-created="${order.date_created}" data-order-id="${order.id}" class="kds-timer-badge border-2 text-base px-3 py-1 rounded-[4px] font-mono-num leading-none ${timerBadgeClass}">
                ${timeFormatted}
              </span>
              <span data-timer-tag="${order.id}" class="font-mono-num text-[10px] font-black uppercase tracking-wider opacity-95">${timerStatusTag}</span>
            </div>
          </div>

          <!-- Corps du Ticket -->
          <div class="p-4 flex-1 flex flex-col">
            <!-- Liste des Plats -->
            <div class="flex-1 space-y-1 ${isCancelledAlert ? 'line-through opacity-50' : ''}">
              ${pizzasHtml}
            </div>

            <!-- Accompagnements Comptoir -->
            ${upsellHtml}

            <!-- Actions Bidirectionnelles KDS (Rush, Pause, Annuler/Ruptures de stock, Imprimer, Retour) -->
            ${!isCancelledAlert ? `
            <div class="flex flex-wrap items-center justify-between gap-1.5 mt-4 pt-2.5 border-t-2 border-dashed border-[#D4CFC4]">
              <div class="flex items-center gap-1.5 flex-wrap">
                <button type="button" data-kds-act="print-80mm" data-oid="${order.id}" class="bg-[#F6F3EC] hover:bg-[#F2B705] text-[#111111] font-mono-num text-[11px] font-extrabold px-2.5 py-1.5 rounded-[3px] border-2 border-[#111111] btn-action flex items-center gap-1 cursor-pointer" title="Imprimer Ticket Thermique 80mm">
                  ${SVG_PRINTER}<span>80MM</span>
                </button>
                ${bipNum ? `
                  <button type="button" data-kds-act="ring-buzzer" data-oid="${order.id}" class="${order.buzzer_rang_at ? 'bg-[#DCFCE7] text-[#166534] border-[#166534]' : 'bg-[#F2B705] text-[#111111] border-[#111111]'} font-mono-num text-[11px] font-black px-2.5 py-1.5 rounded-[3px] border-2 btn-action cursor-pointer uppercase" title="Appeler le bipeur client #${escapeKdsHtml(bipNum)}">
                    🔔 ${order.buzzer_rang_at ? `Bipé #${escapeKdsHtml(bipNum)} ✓` : `Biper #${escapeKdsHtml(bipNum)}`}
                  </button>
                ` : ''}
                ${allowPausePrio ? `
                  <button type="button" data-kds-act="toggle-priority" data-oid="${order.id}" class="${isPriority ? 'bg-[#DC2626] text-[#FFFFFF]' : 'bg-[#FEF3C7] text-[#111111]'} font-mono-num text-[11px] font-black px-2.5 py-1.5 rounded-[3px] border-2 border-[#111111] btn-action cursor-pointer uppercase" title="Passer en Prioritaire (Rush)">🔥 ${isPriority ? 'Rush ON' : 'Rush'}</button>
                  <button type="button" data-kds-act="toggle-pause" data-oid="${order.id}" class="${isPaused ? 'bg-[#334155] text-[#FDE047]' : 'bg-[#F1F5F9] text-[#111111]'} font-mono-num text-[11px] font-black px-2.5 py-1.5 rounded-[3px] border-2 border-[#111111] btn-action cursor-pointer uppercase" title="Mettre en pause">${isPaused ? '▶ Reprendre' : '⏸ Pause'}</button>
                ` : ''}
                ${allowCancel ? `
                  <button type="button" data-kds-act="open-cancel" data-oid="${order.id}" class="bg-[#FEF2F2] hover:bg-[#DC2626] hover:text-[#FFFFFF] text-[#B91C1C] font-mono-num text-[11px] font-black px-2.5 py-1.5 rounded-[3px] border-2 border-[#B91C1C] btn-action cursor-pointer uppercase" title="Annuler / Refuser le ticket">✕ Annuler</button>
                ` : ''}
              </div>
              <div class="flex items-center gap-1.5">
                ${backBtnHtml}
                ${stage === 'prep' ? `<button type="button" data-kds-act="change-stage" data-oid="${order.id}" data-stage="ready" class="bg-[#F6F3EC] hover:bg-[#DCFCE7] text-[#166534] border-2 border-[#166534] font-mono-num font-black text-[11px] px-2.5 py-1.5 rounded-[3px] btn-action cursor-pointer uppercase" title="Passer directement Prête au comptoir">⚡ Prête direct</button>` : ''}
              </div>
            </div>

            <!-- Zone Tactile Géante Pleine Largeur -->
            <div class="mt-2.5">
              ${primaryBtnHtml}
            </div>
            ` : ''}
          </div>
        </div>
      `;
    }

    function updateUndoButtonUI() {
      const btn = document.getElementById('btn-undo');
      const label = document.getElementById('undo-label');
      if (!btn || !label) return;
      if (undoStack.length === 0) {
        btn.disabled = true;
        btn.className = 'bg-[#1A1A1A] text-[#737373] px-3 py-2 rounded-[2px] font-mono-num text-xs font-bold flex items-center gap-1.5 border-2 border-[#333333] opacity-50 cursor-not-allowed';
        label.innerText = 'ANNULER / RAPPELER';
      } else {
        const last = undoStack[undoStack.length - 1];
        btn.disabled = false;
        btn.className = 'bg-[#F2B705] hover:bg-[#E0A800] text-[#111111] px-3 py-2 rounded-[2px] font-mono-num text-xs font-black flex items-center gap-1.5 border-2 border-[#FFFFFF] shadow-sm cursor-pointer';
        label.innerText = `ANNULER / RAPPELER #${last.order.id}`;
      }
    }

    async function undoLastAction() {
      if (undoStack.length === 0) return;
      const last = undoStack.pop();
      updateUndoButtonUI();
      const { order, fromStage, toStage } = last;
      showKdsToast(`TICKET #${order.id} RAPPELÉ`);

      if (toStage === 'completed') {
        const restored = { ...order, kds_stage: fromStage };
        if (!orders.some(o => o.id === restored.id)) {
          orders.unshift(restored);
        }
        renderKDS();
        try {
          await kdsFetch(`/api/orders/${order.id}/recall`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ stage: fromStage })
          });
        } catch (err) {
          console.error('Erreur recall API:', err);
        }
      } else {
        await changeStage(order.id, fromStage, true);
      }
    }

    // ACTIONS TRANSITION DE POSTE (AVEC ANIMATION DE SORTIE GPU FLUIDE)
    async function changeStage(id, newStage, skipUndoPush = false) {
      const numericId = parseInt(id, 10);
      const currentOrder = orders.find(o => o.id === numericId);
      const fromStage = currentOrder ? (currentOrder.kds_stage || 'prep') : null;

      if (!skipUndoPush && currentOrder && fromStage && fromStage !== newStage) {
        undoStack.push({ order: JSON.parse(JSON.stringify(currentOrder)), fromStage, toStage: newStage });
        if (undoStack.length > 10) undoStack.shift();
        updateUndoButtonUI();
      }

      const cards = document.querySelectorAll(`.kds-card[data-order-id="${numericId}"]`);
      const reduced = window.PHMotion && window.PHMotion.prefersReducedMotion();
      if (cards.length > 0 && !reduced && !skipUndoPush) {
        cards.forEach(c => c.classList.add('ph-kds-card-exit'));
        await new Promise(resolve => setTimeout(resolve, 210));
      }

      if (newStage === 'completed') {
        orders = orders.filter(o => o.id !== numericId);
        playChime('bell');
        renderKDS();
      } else {
        const order = orders.find(o => o.id === numericId);
        if (order) {
          order.kds_stage = newStage;
          if (newStage === 'ready') playChime('bell');
          else if (newStage === 'oven') playChime('new_order');
          renderKDS();
        }
      }

      try {
        const res = await kdsFetch(`/api/orders/${numericId}/stage`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ stage: newStage })
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          showKdsToast(`ERREUR SERVEUR #${numericId} : ${errData.error || res.status}`);
          fetchOrders();
        }
      } catch (err) {
        console.error('Erreur PATCH stage:', err);
        showKdsToast(`ERREUR RÉSEAU #${numericId} — RÉESSAYEZ`);
        fetchOrders();
      }
    }

    // IMPRESSION TICKET THERMIQUE 80MM (@media print) + BACKEND ESC/POS
    function printThermal80mm(id) {
      const numericId = parseInt(id, 10);
      const order = orders.find(o => o.id === numericId);
      const printArea = document.getElementById('thermal-print-area');
      if (order && printArea) {
        const serviceType = (order.billing?.last_name || '').replace(/[\[\]]/g, '').trim() || 'SUR PLACE';
        const itemsHtml = (order.line_items || []).map(item => {
          const skip = isItemSkipOven(item);
          const opts = extractItemOptions(item);
          const metaLines = [];
          if (opts.menu_tier) metaLines.push(`  [${opts.menu_tier.toUpperCase()}]`);
          else if (opts.bundle_name) metaLines.push(`  [FORMULE: ${opts.bundle_name}]`);
          if (skip) {
            metaLines.push('  [COMPTOIR / SANS FOUR]');
            if (opts.flavor) metaLines.push(`  * Parfum: ${opts.flavor}${opts.chantilly ? ' / ' + opts.chantilly : ''}`);
          } else {
            if (opts.size || opts.crust) metaLines.push(`  * ${[opts.size, opts.crust].filter(Boolean).join(' • ')}`);
            if (opts.base) metaLines.push(`  * Base: ${opts.base}`);
            if (opts.cooking) metaLines.push(`  * CUISSON: ${opts.cooking}`);
            if (opts.menu_side) metaLines.push(`  -> Accompagnement: ${opts.menu_side}`);
            if (opts.menu_drink) metaLines.push(`  -> Boisson: ${opts.menu_drink}`);
            if (opts.included_sauce) metaLines.push(`  -> Sauces: ${opts.included_sauce}`);
            if (opts.removals.length) metaLines.push(`  * SANS: ${opts.removals.join(', ')}`);
            if (opts.extras.length) metaLines.push(`  * +: ${opts.extras.join(', ')}`);
            if (opts.note) metaLines.push(`  * NOTE: ${opts.note}`);
          }
          return `
            <div style="border-bottom: 1px dashed #000; padding: 4px 0;">
              <div style="font-weight: 700; font-size: 13px;">${item.quantity}x ${escapeKdsHtml(item.name)}</div>
              ${metaLines.map(l => `<div style="font-size: 10px;">${escapeKdsHtml(l)}</div>`).join('')}
            </div>
          `;
        }).join('');

        printArea.innerHTML = `
          <div style="text-align: center; border-bottom: 2px solid #000; padding-bottom: 6px; margin-bottom: 6px;">
            <div style="font-size: 18px; font-weight: 900;">NAPOLI CRUST CO.</div>
            <div style="font-size: 10px;">TICKET CUISINE 80MM</div>
          </div>
          <div style="display: flex; justify-content: space-between; font-weight: 900; font-size: 15px; margin-bottom: 4px;">
            <span>#${escapeKdsHtml(order.id)}</span>
            <span>${escapeKdsHtml(serviceType.toUpperCase())}</span>
          </div>
          <div style="font-size: 10px; margin-bottom: 6px; border-bottom: 1px dashed #000; padding-bottom: 4px;">
            Client: ${escapeKdsHtml(order.billing?.first_name || 'Borne')} • ${new Date().toLocaleTimeString('fr-FR')}
          </div>
          ${itemsHtml}
          <div style="text-align: center; margin-top: 8px; font-size: 10px; font-weight: 700;">
            *** BONNE CUISSON ! ***
          </div>
        `;
        if (typeof window !== 'undefined' && typeof window.print === 'function') {
          tryLocalPrintBridgeKds(order, serviceType).then((printedByBridge) => {
            if (!printedByBridge) window.print();
          });
        }
      }
      reprintTicket(numericId);
    }

    async function tryLocalPrintBridgeKds(order, serviceType) {
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 900);
        const items = (order.line_items || []).map(item => {
          const opts = extractItemOptions(item);
          const details = [];
          if (opts.menu_tier) details.push(`[${opts.menu_tier.toUpperCase()}]`);
          if (opts.size || opts.crust) details.push([opts.size, opts.crust].filter(Boolean).join(' / '));
          if (opts.base) details.push('Base: ' + opts.base);
          if (opts.cooking) details.push('CUISSON: ' + opts.cooking);
          if (opts.menu_side) details.push('-> Accomp.: ' + opts.menu_side);
          if (opts.menu_drink) details.push('-> Boisson: ' + opts.menu_drink);
          if (opts.included_sauce) details.push('-> Sauces: ' + opts.included_sauce);
          if (opts.removals.length) details.push('SANS: ' + opts.removals.join(', '));
          if (opts.extras.length) details.push('+: ' + opts.extras.join(', '));
          if (opts.note) details.push('NOTE: ' + opts.note);
          return { qty: item.quantity, name: decodeKdsEntities(item.name), details };
        });
        const res = await fetch('http://localhost:9100/print', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            kind: 'KDS',
            order_id: order.id,
            service: serviceType,
            scheduled_slot: getOrderScheduledSlot(order),
            customer: order.billing?.first_name || 'Client',
            items
          }),
          signal: ctrl.signal
        });
        clearTimeout(t);
        if (res.ok) { showKdsToast(`BON #${order.id} IMPRIMÉ (PONT 80MM)`); return true; }
      } catch (e) {}
      return false;
    }

    // RÉIMPRESSION DU TICKET RÉSEAU ESC/POS
    async function reprintTicket(id) {
      try {
        await kdsFetch(`/api/orders/${id}/print`, { method: 'POST' });
      } catch (e) {
        console.warn('Erreur print API:', e);
      }
    }

    // GESTION WEBSOCKETS EN TEMPS RÉEL (MULTI-TENANT + RECONNECT + FALLBACK POLLING 10s)
    function resolveIncomingKdsStage(order, fallbackStage) {
      if (!order) return fallbackStage || 'prep';
      if (order.kds_stage) return order.kds_stage;
      if (Array.isArray(order.meta_data)) {
        const m = order.meta_data.find(x => x && x.key === '_kds_stage' && x.value);
        if (m) return String(m.value);
      }
      if (order.status === 'completed' || order.lifecycle_status === 'COMPLETED') return 'completed';
      return fallbackStage || 'prep';
    }

    function handleIncomingKdsOrder(order) {
      if (!order || !order.id) return;
      if (!isOrderAllowedOnKds(order)) return;
      const existingIdx = orders.findIndex(o => Number(o.id) === Number(order.id));
      const existingStage = existingIdx >= 0 ? orders[existingIdx].kds_stage : null;
      const resolvedStage = resolveIncomingKdsStage(order, existingStage || 'prep');
      if (resolvedStage === 'completed' || order.status === 'completed') {
        if (existingIdx >= 0) {
          orders = orders.filter(o => Number(o.id) !== Number(order.id));
          renderKDS();
        }
        return;
      }
      order.kds_stage = resolvedStage;
      if (existingIdx >= 0) {
        orders[existingIdx] = Object.assign({}, orders[existingIdx], order, { kds_stage: resolvedStage });
      } else {
        orders.unshift(order);
        playChime(order.kds_stage === 'ready' ? 'bell' : 'new_order');
      }
      renderKDS();
    }

    socket.on('order:modified', (payload) => {
      if (!payload) return;
      const ord = payload.order || payload;
      const oid = Number(ord.id || payload.order_id || 0);
      if (!oid) return;
      if (!isOrderAllowedOnKds(ord)) return;
      const idx = orders.findIndex(o => Number(o.id) === oid);
      const merged = {
        ...(idx >= 0 ? orders[idx] : {}),
        ...ord,
        revision: Number(payload.revision || ord.revision || 2),
        last_diff: payload.diff || payload.last_diff || ord.last_diff || null
      };
      if (idx >= 0) orders[idx] = merged;
      else orders.unshift(merged);
      playChime('new_order');
      showKdsToast(`⚠️ COMMANDE #${oid} MODIFIÉE EN CAISSE (v${merged.revision})`);
      renderKDS();
    });

    socket.on('order:cancelled', (payload) => {
      if (!payload) return;
      const oid = Number(payload.id || payload.order_id || 0);
      if (!oid) return;
      const idx = orders.findIndex(o => Number(o.id) === oid);
      if (idx >= 0) {
        orders[idx] = {
          ...orders[idx],
          status: 'cancelled',
          lifecycle_status: 'CANCELLED',
          cancel_reason: payload.cancel_reason || payload.reason || 'Annulée',
          _kdsCancelledAlert: true
        };
        playChime('bell');
        showKdsToast(`🛑 COMMANDE #${oid} ANNULÉE — STOPPER LA PRÉPARATION !`);
        renderKDS();
        setTimeout(() => dismissCancelledKdsCard(oid), 45000);
      }
    });

    socket.on('order:status_changed', (payload) => {
      if (!payload) return;
      const oid = Number(payload.id || payload.order_id || 0);
      const idx = orders.findIndex(o => Number(o.id) === oid);
      if (idx >= 0) {
        if (payload.is_priority !== undefined) orders[idx].is_priority = Boolean(payload.is_priority);
        if (payload.is_paused !== undefined) orders[idx].is_paused = Boolean(payload.is_paused);
        if (payload.stage && payload.stage !== 'completed') orders[idx].kds_stage = payload.stage;
        else if (payload.stage === 'completed') orders = orders.filter(o => Number(o.id) !== oid);
        renderKDS();
      }
    });

    socket.on('config:updated', (cfg) => {
      if (cfg && cfg.modules) {
        kdsTenantConfig = cfg;
        fetchOrders();
      }
    });

    socket.on('buzzer:ring', (payload) => {
      if (!payload) return;
      const oid = Number(payload.id || payload.order_id || 0);
      const puck = String(payload.bipper_number || '').trim();
      const idx = orders.findIndex((o) => Number(o.id) === oid);
      if (idx >= 0) {
        orders[idx].bipper_number = puck || orders[idx].bipper_number;
        orders[idx].buzzer_rang_at = payload.rang_at || new Date().toISOString();
        renderKDS();
      }
      if (puck) {
        playTone(1046, 'triangle', 0.16, 0, 0.22);
        playTone(1318, 'triangle', 0.22, 0.18, 0.24);
        showKdsToast(`🔔 BIPEUR #${puck} APPELÉ (COMMANDE #${oid}) — VÉRIFIEZ LA BASE SI NON CONNECTÉE`);
      }
    });

    socket.on('connect', () => {
      socket.emit('join_tenant', { tenant: KDS_TENANT_ID, module: 'kds' });
      document.getElementById('socket-status').innerText = 'CONNECTÉ EN DIRECT';
      document.getElementById('socket-status').className = 'text-[10px] font-mono-num text-[#22C55E] font-bold uppercase';
      fetchOrders();
    });

    if (socket.io && typeof socket.io.on === 'function') {
      socket.io.on('reconnect', () => {
        socket.emit('join_tenant', { tenant: KDS_TENANT_ID, module: 'kds' });
        fetchOrders();
      });
    }

    socket.on('disconnect', () => {
      document.getElementById('socket-status').innerText = 'DÉCONNECTÉ (POLLING 10s...)';
      document.getElementById('socket-status').className = 'text-[10px] font-mono-num text-[#D92323] font-bold uppercase';
    });

    socket.on('new_order', handleIncomingKdsOrder);
    socket.on('order:new', handleIncomingKdsOrder);
    socket.on('orders:update', (evt) => {
      if (!evt) { fetchOrders(); return; }
      if (evt.type === 'stage') {
        const oid = Number(evt.id || evt.order?.id || 0);
        const stg = evt.stage || evt.order?.kds_stage;
        if (oid && stg === 'completed') {
          orders = orders.filter(o => Number(o.id) !== oid);
          renderKDS();
          return;
        }
        if (evt.order && stg) {
          evt.order.kds_stage = stg;
          handleIncomingKdsOrder(evt.order);
          return;
        }
        if (oid && stg) {
          const o = orders.find(ord => Number(ord.id) === oid);
          if (o) { o.kds_stage = stg; renderKDS(); }
          return;
        }
      }
      if (evt.order) {
        handleIncomingKdsOrder(evt.order);
      } else {
        fetchOrders();
      }
    });

    setInterval(() => {
      if (!socket.connected) {
        fetchOrders();
      }
    }, 10000);

    socket.on('kds_stage_changed', ({ id, stage }) => {
      if (stage === 'completed') {
        orders = orders.filter(o => o.id !== id);
      } else {
        const o = orders.find(ord => ord.id === id);
        if (o) o.kds_stage = stage;
      }
      renderKDS();
    });

    socket.on('order_recalled', (order) => {
      if (!order || !order.id) return;
      orders = orders.filter(o => o.id !== order.id);
      orders.unshift(order);
      playChime('new_order');
      renderKDS();
    });

    // =========================================================================
    // FICHES RECETTES EXPRESS (BUILD CARDS) — TEMPS RÉEL MULTI-TENANT
    // =========================================================================
    function normRecipeStr(str) {
      return decodeKdsEntities(str || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
    }

    function stripMenuSuffix(name) {
      return normRecipeStr(name).replace(/\s*\(menu[^)]*\)\s*$/i, '').trim();
    }

    function showKdsToast(msg) {
      const el = document.getElementById('kds-toast');
      if (!el) return;
      el.innerText = msg;
      el.classList.remove('hidden');
      if (kdsToastTimer) clearTimeout(kdsToastTimer);
      kdsToastTimer = setTimeout(() => el.classList.add('hidden'), 2800);
    }

    function applyRecipesPayload(payload) {
      const src = (payload && typeof payload.recipes === 'object') ? payload.recipes : {};
      const byId = {};
      const byName = {};
      Object.entries(src).forEach(([k, entry]) => {
        if (!entry || typeof entry !== 'object') return;
        const pid = Number(entry.product_id || k || 0);
        if (pid > 0) byId[String(pid)] = entry;
        const cleanName = stripMenuSuffix(entry.name || '');
        if (cleanName) byName[cleanName] = entry;
      });
      kdsRecipesById = byId;
      kdsRecipesByName = byName;

      // Si une modale fiche est actuellement ouverte, on la rafraîchit instantanément
      if (activeRecipeCtx) {
        openRecipeModal(activeRecipeCtx.orderId, activeRecipeCtx.itemIdx);
      }
    }

    async function fetchRecipes() {
      try {
        const res = await fetch('/api/recipes');
        if (!res.ok) return;
        const data = await res.json();
        applyRecipesPayload(data);
      } catch (e) {
        console.warn('Erreur chargement fiches recettes:', e);
      }
    }

    function findRecipeForItem(productId, itemName) {
      const pidKey = String(Number(productId) || 0);
      if (pidKey !== '0' && kdsRecipesById[pidKey]) return kdsRecipesById[pidKey];

      const cleanTarget = stripMenuSuffix(itemName || '');
      if (cleanTarget && kdsRecipesByName[cleanTarget]) return kdsRecipesByName[cleanTarget];

      if (cleanTarget) {
        const matchKey = Object.keys(kdsRecipesByName).find(
          k => k.includes(cleanTarget) || cleanTarget.includes(k)
        );
        if (matchKey) return kdsRecipesByName[matchKey];
      }
      return null;
    }

    const RECIPE_REMOVAL_SYNONYMS = {
      cornichon: ['cornichon', 'pickle'],
      oignon: ['oignon'],
      tomate: ['tomate'],
      olive: ['olive'],
      champignon: ['champignon'],
      salade: ['salade', 'iceberg', 'romaine', 'roquette'],
      roquette: ['roquette'],
      fromage: ['fromage', 'mozzarella', 'fior di latte', 'cheddar', 'chevre', 'gorgonzola', 'parmesan', 'parmigiano', 'raclette', 'ricotta', 'boursin', 'burrata'],
      crudite: ['crudite', 'salade', 'iceberg', 'tomate', 'oignon', 'cornichon', 'pickle'],
      sauce: ['sauce', 'biggy', 'algerienne', 'samourai', 'ketchup', 'mayo', 'mayonnaise', 'cesar', 'yaourt', 'pesto', 'bbq'],
      noix: ['noix', 'noisette', 'pistache', 'cacahuete'],
      crouton: ['crouton'],
      parmesan: ['parmesan', 'parmigiano'],
      chantilly: ['chantilly'],
      avocat: ['avocat'],
      miel: ['miel'],
      epinard: ['epinard'],
      poivron: ['poivron'],
      mais: ['mais'],
      jalapeno: ['jalapeno']
    };

    function ingredientMatchesRemoval(ingredientLine, removalLabel) {
      const ingNorm = normRecipeStr(ingredientLine);
      const remClean = normRecipeStr(removalLabel).replace(/^(sans|pas de|pas d'|ni)\s+/i, '').trim();
      if (!ingNorm || !remClean) return false;

      const tokens = remClean.split(/[\s,+/]+/).filter(w => w.length >= 3);
      if (tokens.length === 0) return ingNorm.includes(remClean);

      return tokens.some(tok => {
        const stem = tok.replace(/[sx]$/, '');
        const syns = RECIPE_REMOVAL_SYNONYMS[stem] || RECIPE_REMOVAL_SYNONYMS[tok] || [stem, tok];
        return syns.some(kw => kw && ingNorm.includes(kw));
      });
    }

    function getStationBadgeStyle(stationStr) {
      const s = normRecipeStr(stationStr);
      if (s.includes('bar') || s.includes('froid') || s.includes('comptoir') || s.includes('blender')) {
        return 'bg-[#0284C7] text-[#FFFFFF]';
      }
      if (s.includes('plancha') || s.includes('friteuse') || s.includes('grill')) {
        return 'bg-[#EA580C] text-[#FFFFFF]';
      }
      return 'bg-[#D92323] text-[#FFFFFF]';
    }

    function renderRecipeModalContent({ title, productId, qty, orderId, opts }) {
      const recipe = findRecipeForItem(productId, title);
      const stationEl = document.getElementById('rcp-station-badge');
      const titleEl = document.getElementById('rcp-title');
      const ctxEl = document.getElementById('rcp-context-pills');
      const bodyEl = document.getElementById('rcp-body');

      const stationLabel = (recipe && recipe.station) ? recipe.station : 'POSTE NON DÉFINI';
      stationEl.innerText = stationLabel.toUpperCase();
      stationEl.className = `${getStationBadgeStyle(stationLabel)} font-mono-num text-xs font-extrabold px-2.5 py-0.5 rounded-[2px] uppercase`;
      titleEl.innerText = decodeKdsEntities(title || 'PRODUIT');

      const pills = [];
      if (orderId) pills.push(`<span class="bg-[#FFFFFF] text-[#111111] font-mono-num text-xs font-extrabold px-2.5 py-0.5 rounded-[2px]">TICKET #${orderId}${qty ? ` • ${qty}x` : ''}</span>`);
      if (opts?.menu_tier) pills.push(`<span class="bg-[#F2B705] text-[#111111] font-mono-num text-xs font-extrabold px-2.5 py-0.5 rounded-[2px] uppercase">${escapeKdsHtml(opts.menu_tier)}</span>`);
      else if (opts?.bundle_name) pills.push(`<span class="bg-[#F2B705] text-[#111111] font-mono-num text-xs font-extrabold px-2.5 py-0.5 rounded-[2px] uppercase">${escapeKdsHtml(opts.bundle_name)}</span>`);
      const sizeCrust = formatSizeCrustLabel(opts?.size, opts?.crust);
      if (sizeCrust) pills.push(`<span class="bg-[#262626] text-[#FFFFFF] border border-[#525252] font-mono-num text-xs font-extrabold px-2.5 py-0.5 rounded-[2px] uppercase">${escapeKdsHtml(sizeCrust)}</span>`);
      if (opts?.base) pills.push(`<span class="bg-[#262626] text-[#F2B705] border border-[#525252] font-mono-num text-xs font-extrabold px-2.5 py-0.5 rounded-[2px] uppercase">BASE: ${escapeKdsHtml(opts.base)}</span>`);
      if (opts?.cooking) pills.push(`<span class="bg-[#F2B705] text-[#111111] font-mono-num text-xs font-extrabold px-2.5 py-0.5 rounded-[2px] uppercase">🔥 CUISSON: ${escapeKdsHtml(opts.cooking)}</span>`);
      if (opts?.flavor) pills.push(`<span class="bg-[#38BDF8] text-[#111111] font-mono-num text-xs font-extrabold px-2.5 py-0.5 rounded-[2px] uppercase">${escapeKdsHtml(opts.flavor)}${opts?.chantilly ? ' • ' + escapeKdsHtml(opts.chantilly) : ''}</span>`);
      ctxEl.innerHTML = pills.join('');

      const removals = Array.isArray(opts?.removals) ? opts.removals : [];
      const extras = Array.isArray(opts?.extras) ? opts.extras : [];
      const matchedRemovals = new Set();

      let html = '';

      if (recipe && Array.isArray(recipe.ingredients) && recipe.ingredients.length > 0) {
        const listHtml = recipe.ingredients.map(ing => {
          const hit = removals.find(rem => ingredientMatchesRemoval(ing, rem));
          if (hit) matchedRemovals.add(hit);
          if (hit) {
            return `
              <li class="flex items-center justify-between gap-3 p-3.5 rounded-[3px] bg-[#FEF2F2] border-2 border-[#D92323]">
                <div class="flex items-center gap-3 min-w-0">
                  <span class="w-7 h-7 rounded-[2px] bg-[#D92323] text-[#FFFFFF] font-mono-num text-base font-extrabold flex items-center justify-center shrink-0">✕</span>
                  <span class="text-lg sm:text-xl font-extrabold text-[#D92323] line-through decoration-2 leading-snug">${escapeKdsHtml(ing)}</span>
                </div>
                <span class="shrink-0 bg-[#D92323] text-[#FFFFFF] font-mono-num text-[11px] font-extrabold px-2.5 py-1 rounded-[2px] uppercase">NE PAS METTRE</span>
              </li>
            `;
          }
          return `
            <li class="flex items-center gap-3 p-3.5 rounded-[3px] bg-[#FFFFFF] border-2 border-[#111111]">
              <span class="w-7 h-7 rounded-[2px] bg-[#111111] text-[#F2B705] font-mono-num text-base font-extrabold flex items-center justify-center shrink-0">✓</span>
              <span class="text-lg sm:text-xl font-extrabold text-[#111111] leading-snug">${escapeKdsHtml(ing)}</span>
            </li>
          `;
        }).join('');

        const unmatchedRemovals = removals.filter(r => !matchedRemovals.has(r));
        if (unmatchedRemovals.length > 0) {
          html += `
            <div class="bg-[#D92323] text-[#FFFFFF] border-2 border-[#111111] p-3.5 rounded-[3px]">
              <div class="font-mono-num text-xs font-extrabold uppercase tracking-wider mb-1.5">⛔ RETRAITS CLIENT À RESPECTER</div>
              <div class="flex flex-wrap gap-2">
                ${unmatchedRemovals.map(r => `<span class="bg-[#FFFFFF] text-[#D92323] font-display text-lg px-3 py-1 rounded-[2px] uppercase">${escapeKdsHtml(r.toUpperCase().startsWith('SANS') ? r : ('SANS ' + r))}</span>`).join('')}
              </div>
            </div>
          `;
        }

        html += `
          <div>
            <div class="font-mono-num text-xs font-extrabold text-[#525252] uppercase tracking-wider mb-2">INGRÉDIENTS &amp; DOSAGES (${recipe.ingredients.length})</div>
            <ul class="space-y-2">${listHtml}</ul>
          </div>
        `;
      } else {
        html += `
          <div class="bg-[#FFFFFF] border-2 border-dashed border-[#A3A3A3] p-6 rounded-[3px] text-center">
            <p class="font-display text-xl text-[#525252] uppercase">Aucune fiche recette enregistrée pour ce produit</p>
            <p class="font-mono-num text-xs text-[#737373] mt-1.5">Configurez cette fiche depuis WordPress / Pizza Hub OS / Fiches Recettes.</p>
          </div>
        `;
        if (removals.length > 0) {
          html += `
            <div class="bg-[#D92323] text-[#FFFFFF] border-2 border-[#111111] p-4 rounded-[3px]">
              <div class="font-mono-num text-xs font-extrabold uppercase tracking-wider mb-2">⛔ RETRAITS CLIENT</div>
              <div class="flex flex-wrap gap-2">
                ${removals.map(r => `<span class="bg-[#FFFFFF] text-[#D92323] font-display text-lg px-3 py-1 rounded-[2px] uppercase">${escapeKdsHtml(r.toUpperCase().startsWith('SANS') ? r : ('SANS ' + r))}</span>`).join('')}
              </div>
            </div>
          `;
        }
      }

      if (extras.length > 0) {
        html += `
          <div class="bg-[#16A34A] text-[#FFFFFF] border-2 border-[#111111] shadow-[3px_3px_0px_#111111] p-4 rounded-[3px]">
            <div class="font-mono-num text-xs font-extrabold uppercase tracking-wider mb-2">✅ À AJOUTER (SUPPLÉMENTS CLIENT)</div>
            <div class="space-y-1.5">
              ${extras.map(ex => `<div class="font-display text-2xl leading-tight uppercase">+ ${escapeKdsHtml(ex)}</div>`).join('')}
            </div>
          </div>
        `;
      }

      if (opts?.menu_side || opts?.menu_drink || opts?.included_sauce || opts?.note) {
        html += `
          <div class="bg-[#FFFFFF] border-2 border-[#111111] p-3.5 rounded-[3px] space-y-1.5 font-mono-num text-sm">
            ${opts.menu_side ? `<div class="font-extrabold"><span class="text-[#525252]">↳ ACCOMPAGNEMENT :</span> ${escapeKdsHtml(opts.menu_side)}</div>` : ''}
            ${opts.menu_drink ? `<div class="font-extrabold"><span class="text-[#525252]">↳ BOISSON :</span> ${escapeKdsHtml(opts.menu_drink)}</div>` : ''}
            ${opts.included_sauce ? `<div class="font-extrabold"><span class="text-[#525252]">↳ SAUCES :</span> ${escapeKdsHtml(opts.included_sauce)}</div>` : ''}
            ${opts.note ? `<div class="pt-1"><span class="inline-block bg-[#111111] text-[#F2B705] px-2.5 py-1 rounded-[2px] font-extrabold uppercase">NOTE CLIENT : ${escapeKdsHtml(opts.note)}</span></div>` : ''}
          </div>
        `;
      }

      if (recipe && Array.isArray(recipe.allergens) && recipe.allergens.length > 0) {
        html += `
          <div class="bg-[#FFF7ED] text-[#9A3412] border-2 border-[#EA580C] p-3.5 rounded-[3px]">
            <div class="font-mono-num text-xs font-extrabold uppercase tracking-wider mb-1.5">⚠️ ALLERGÈNES OFFICIELS (UE)</div>
            <div class="flex flex-wrap gap-1.5">
              ${recipe.allergens.map(al => `<span class="bg-[#FFFFFF] text-[#9A3412] border border-[#EA580C] font-mono-num text-xs font-extrabold px-2.5 py-0.5 rounded-[2px] uppercase">${escapeKdsHtml(al)}</span>`).join('')}
            </div>
          </div>
        `;
      }

      if (recipe && recipe.tip) {
        html += `
          <div class="bg-[#F2B705] text-[#111111] border-2 border-[#111111] shadow-[3px_3px_0px_#111111] p-4 rounded-[3px]">
            <div class="font-mono-num text-xs font-extrabold uppercase tracking-wider mb-1">⚡ ASTUCE MONTAGE / FINITION</div>
            <p class="text-lg font-extrabold leading-snug">${escapeKdsHtml(recipe.tip)}</p>
          </div>
        `;
      }

      bodyEl.innerHTML = html;
      const modal = document.getElementById('modal-recipe-express');
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }

    function openRecipeModal(orderId, itemIdx) {
      const order = orders.find(o => Number(o.id) === Number(orderId));
      const item = order && Array.isArray(order.line_items) ? order.line_items[itemIdx] : null;
      if (!item) return;
      activeRecipeCtx = { orderId: Number(orderId), itemIdx: Number(itemIdx) };
      renderRecipeModalContent({
        title: item.name,
        productId: item.product_id,
        qty: item.quantity,
        orderId: order.id,
        opts: extractItemOptions(item)
      });
    }

    function closeRecipeModal() {
      activeRecipeCtx = null;
      const modal = document.getElementById('modal-recipe-express');
      if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
      }
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && activeRecipeCtx) closeRecipeModal();
    });

    socket.on('recipes_updated', (payload) => {
      applyRecipesPayload(payload);
      showKdsToast(`FICHES RECETTES MISES À JOUR (${payload?.count ?? Object.keys(payload?.recipes || {}).length})`);
    });

    // MISE À JOUR DES CHRONOS UNIQUEMENT (SANS RECRÉER LE DOM)
    function updateTimersOnly() {
      const now = new Date();
      document.getElementById('clock').innerText = now.toLocaleTimeString('fr-FR');
      document.querySelectorAll('.kds-timer-badge').forEach((badge) => {
        const createdAttr = badge.getAttribute('data-created');
        if (!createdAttr) return;
        const diffMs = Math.max(0, now - new Date(createdAttr));
        const diffMinutes = Math.floor(diffMs / 60000);
        const diffSeconds = Math.floor((diffMs % 60000) / 1000);
        badge.innerText = `${String(diffMinutes).padStart(2, '0')}:${String(diffSeconds).padStart(2, '0')}`;

        const lvl = getTimerLevel(diffMinutes);
        badge.className = `kds-timer-badge border-2 text-base px-3 py-1 rounded-[4px] font-mono-num leading-none ${getTimerClass(diffMinutes)}`;

        const oid = badge.getAttribute('data-order-id');
        if (oid) {
          document.querySelectorAll(`.kds-card[data-order-id="${oid}"]`).forEach((card) => {
            card.classList.remove('timer-green', 'timer-orange', 'timer-red', 'urgent', 'ph-kds-urgent-pulse');
            if (lvl === 'red') card.classList.add('timer-red', 'urgent', 'ph-kds-urgent-pulse');
            else if (lvl === 'orange') card.classList.add('timer-orange');
            else card.classList.add('timer-green');
          });
          document.querySelectorAll(`[data-timer-tag="${oid}"]`).forEach((tag) => {
            tag.innerText = lvl === 'red' ? '🔥 RETARD' : (lvl === 'orange' ? '⏱ ATTENTION' : '✓ À L\'HEURE');
          });
        }
      });
    }

    // RAFRAÎCHISSEMENT HORLOGE ET CHRONOMÈTRES CHAQUE SECONDE
    setInterval(updateTimersOnly, 1000);

    // =========================================================================
    // MODULE 1 : TEMPS D'ATTENTE DYNAMIQUE & STATUT COMMANDES EN LIGNE (OUVERT / FERMÉ)
    // =========================================================================
    let kdsServiceState = { prep_time_minutes: 20, orders_paused: false };

    function getOrderScheduledSlot(order) {
      if (order?.scheduled_slot && String(order.scheduled_slot).toUpperCase() !== 'ASAP') return String(order.scheduled_slot).trim();
      const m = (order?.meta_data || []).find(x => x && (x.key === '_scheduled_slot' || x.key === 'Créneau'));
      const val = m ? String(m.value || '').trim() : '';
      return (val && val.toUpperCase() !== 'ASAP') ? val : '';
    }

    function renderKdsServiceControls() {
      const badge = document.getElementById('kds-prep-badge');
      const pauseBtn = document.getElementById('kds-pause-btn');
      if (badge) badge.innerText = `~${kdsServiceState.prep_time_minutes || 20} MIN`;
      if (pauseBtn) {
        if (kdsServiceState.orders_paused) {
          pauseBtn.innerText = '● EN LIGNE : FERMÉ';
          pauseBtn.className = 'px-3 py-1.5 bg-[#D92323] hover:bg-[#B91C1C] text-[#FFFFFF] border-2 border-[#FFFFFF] rounded-[2px] font-mono-num text-xs font-extrabold uppercase cursor-pointer';
        } else {
          pauseBtn.innerText = '● EN LIGNE : OUVERT';
          pauseBtn.className = 'px-3 py-1.5 bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] border-2 border-[#FFFFFF] rounded-[2px] font-mono-num text-xs font-extrabold uppercase cursor-pointer';
        }
      }
    }

    async function fetchServiceState() {
      try {
        const res = await fetch('/api/service');
        if (!res.ok) return;
        const data = await res.json();
        kdsServiceState = {
          prep_time_minutes: data.prep_time_minutes || 20,
          orders_paused: Boolean(data.orders_paused)
        };
        renderKdsServiceControls();
      } catch (e) {}
    }

    async function kdsAdjustPrepTime(delta) {
      try {
        const res = await kdsFetch('/api/service', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-app-module': 'kds' },
          body: JSON.stringify({ delta_minutes: delta })
        });
        if (res.ok) {
          const data = await res.json();
          kdsServiceState.prep_time_minutes = data.prep_time_minutes;
          renderKdsServiceControls();
          showKdsToast(`DÉLAI MIS À JOUR : ~${data.prep_time_minutes} MIN`);
        }
      } catch (e) {}
    }

    async function kdsToggleOnlineOrders() {
      try {
        const nextPaused = !kdsServiceState.orders_paused;
        const res = await kdsFetch('/api/service', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-app-module': 'kds' },
          body: JSON.stringify({ orders_paused: nextPaused })
        });
        if (res.ok) {
          const data = await res.json();
          kdsServiceState.orders_paused = Boolean(data.orders_paused);
          renderKdsServiceControls();
          showKdsToast(kdsServiceState.orders_paused ? 'COMMANDES EN LIGNE : FERMÉ' : 'COMMANDES EN LIGNE : OUVERT');
        }
      } catch (e) {}
    }

    socket.on('service_status_updated', (data) => {
      if (!data) return;
      kdsServiceState = {
        prep_time_minutes: data.prep_time_minutes || kdsServiceState.prep_time_minutes,
        orders_paused: Boolean(data.orders_paused)
      };
      renderKdsServiceControls();
    });

    // =========================================================================
    // V9.0 ACTIONS BIDIRECTIONNELLES KDS (RUSH, PAUSE, ANNULER + Ruptures de stock 1-CLIC)
    // =========================================================================
    let kdsCancelTargetId = 0;

    function dismissCancelledKdsCard(orderId) {
      orders = orders.filter(o => !(Number(o.id) === Number(orderId) && o._kdsCancelledAlert));
      renderKDS();
    }

    async function toggleKdsPriority(orderId) {
      const ord = orders.find(o => Number(o.id) === Number(orderId));
      if (!ord) return;
      const next = !Boolean(ord.is_priority);
      ord.is_priority = next;
      renderKDS();
      try {
        await kdsFetch(`/api/orders/${orderId}/status`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isPriority: next })
        });
        showKdsToast(next ? `🔥 TICKET #${orderId} PASSÉ EN PRIORITAIRE (RUSH)` : `TICKET #${orderId} : PRIORITÉ NORMALE`);
      } catch (e) {}
    }

    async function toggleKdsPause(orderId) {
      const ord = orders.find(o => Number(o.id) === Number(orderId));
      if (!ord) return;
      const next = !Boolean(ord.is_paused);
      ord.is_paused = next;
      renderKDS();
      try {
        await kdsFetch(`/api/orders/${orderId}/status`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isPaused: next })
        });
        showKdsToast(next ? `⏸ TICKET #${orderId} MIS EN PAUSE` : `▶ TICKET #${orderId} REPRIS`);
      } catch (e) {}
    }

    async function ringBuzzerKds(orderId, btnEl) {
      const oid = Number(orderId);
      const target = orders.find(o => Number(o.id) === oid);
      if (!target) return;
      if (btnEl) { btnEl.disabled = true; btnEl.textContent = '🔔 Appel...'; }
      try {
        const res = await kdsFetch(`/api/orders/${oid}/ring-buzzer`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ bipper_number: target.bipper_number || undefined })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Erreur appel bipeur');
        target.buzzer_rang_at = data.rang_at || new Date().toISOString();
        fetch('http://127.0.0.1:9100/buzzer/ring', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Print-Bridge': '1' },
          body: JSON.stringify({ bipper_number: data.bipper_number })
        }).catch(() => {});
        renderKDS();
        showKdsToast(`🔔 BIPEUR #${data.bipper_number} SONNÉ POUR #${oid} !`);
      } catch (e) {
        if (btnEl) { btnEl.disabled = false; btnEl.textContent = '🔔 Biper'; }
        showKdsToast('ERREUR BIPEUR : ' + e.message);
      }
    }

    function ensureKdsCancelModalDom() {
      if (document.getElementById('kds-cancel-modal')) return;
      const div = document.createElement('div');
      div.id = 'kds-cancel-modal';
      div.className = 'fixed inset-0 bg-black/75 hidden items-center justify-center p-4 z-[90]';
      div.innerHTML = `
        <div class="bg-[#FFFFFF] text-[#111111] border-4 border-[#111111] rounded-xl max-w-md w-full p-5 shadow-2xl space-y-4">
          <div class="flex items-center justify-between border-b-2 border-[#111111] pb-2">
            <h3 id="kds-cancel-title" class="font-display text-2xl font-black uppercase">✕ Annuler Ticket #--</h3>
            <button type="button" data-kds-act="close-cancel" class="w-9 h-9 rounded border-2 border-[#111111] font-black text-lg cursor-pointer">&times;</button>
          </div>
          <div class="space-y-2">
            <div class="font-mono-num text-xs font-black uppercase text-[#525252]">Motif obligatoire (notifie la caisse en direct) :</div>
            <div class="grid grid-cols-1 gap-2">
              <button type="button" data-kds-act="submit-cancel" data-val="out_of_stock" class="py-3 px-4 rounded border-2 border-[#111111] bg-[#FEE2E2] hover:bg-[#DC2626] hover:text-[#FFFFFF] font-mono-num text-sm font-black uppercase text-left cursor-pointer">🚫 Rupture ingrédient (+ Ruptures de stock ci-dessous)</button>
              <button type="button" data-kds-act="submit-cancel" data-val="entry_error" class="py-3 px-4 rounded border-2 border-[#111111] bg-[#FEF3C7] hover:bg-[#F59E0B] font-mono-num text-sm font-black uppercase text-left cursor-pointer">⚠️ Erreur de commande</button>
              <button type="button" data-kds-act="submit-cancel" data-val="client_abandoned" class="py-3 px-4 rounded border-2 border-[#111111] bg-[#F1F5F9] hover:bg-[#CBD5E1] font-mono-num text-sm font-black uppercase text-left cursor-pointer">🚶 Client parti</button>
              <div class="flex gap-2 pt-1">
                <input id="kds-cancel-custom-reason" type="text" maxlength="100" placeholder="Autre motif personnalisé..." class="flex-1 px-3 py-2.5 rounded border-2 border-[#111111] font-mono-num text-xs font-bold outline-none">
                <button type="button" data-kds-act="submit-cancel" data-val="other" class="px-3.5 py-2.5 rounded border-2 border-[#111111] bg-[#111111] text-[#FFFFFF] font-mono-num text-xs font-black uppercase cursor-pointer">Valider</button>
              </div>
            </div>
          </div>
          <div id="kds-cancel-86-wrap" class="bg-[#FFF7ED] border-2 border-[#EA580C] rounded-lg p-3 space-y-1.5">
            <div class="font-mono-num text-[11px] font-black uppercase text-[#C2410C]">Option 1-clic Ruptures de stock (si Rupture) :</div>
            <div id="kds-cancel-86-items" class="space-y-1 max-h-36 overflow-y-auto text-xs font-bold"></div>
          </div>
        </div>
      `;
      document.body.appendChild(div);
    }

    function openKdsCancelModal(orderId) {
      ensureKdsCancelModalDom();
      kdsCancelTargetId = Number(orderId);
      const ord = orders.find(o => Number(o.id) === kdsCancelTargetId);
      document.getElementById('kds-cancel-title').textContent = `✕ Annuler Ticket #${kdsCancelTargetId}`;
      const list = document.getElementById('kds-cancel-86-items');
      const items = (ord && Array.isArray(ord.line_items)) ? ord.line_items : [];
      list.innerHTML = items.map(it => `
        <label class="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" class="kds-86-cb w-4 h-4 accent-[#DC2626]" value="${Number(it.product_id || 0)}" checked>
          <span>Passer « ${escapeKdsHtml(it.name)} » en RUPTURE Ruptures de stock</span>
        </label>
      `).join('');
      document.getElementById('kds-cancel-modal').classList.replace('hidden', 'flex');
    }

    function closeKdsCancelModal() {
      const m = document.getElementById('kds-cancel-modal');
      if (m) m.classList.replace('flex', 'hidden');
    }

    async function submitKdsCancel(reasonCode) {
      const oid = kdsCancelTargetId;
      if (!oid) return;
      const customReason = String(document.getElementById('kds-cancel-custom-reason')?.value || '').trim();
      const oosIds = reasonCode === 'out_of_stock'
        ? Array.from(document.querySelectorAll('.kds-86-cb:checked')).map(cb => parseInt(cb.value, 10)).filter(n => n > 0)
        : [];
      const customInput = document.getElementById('kds-cancel-custom-reason');
      if (customInput) customInput.value = '';
      closeKdsCancelModal();
      try {
        const res = await kdsFetch(`/api/orders/${oid}/cancel`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            reason_code: reasonCode,
            custom_reason: customReason,
            reason: (reasonCode === 'other' && customReason) ? customReason : reasonCode,
            staff_name: 'Cuisine KDS',
            out_of_stock_product_ids: oosIds
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Erreur annulation KDS');
        orders = orders.filter(o => Number(o.id) !== oid);
        renderKDS();
        showKdsToast(oosIds.length > 0 ? `✕ TICKET #${oid} ANNULÉ + ${oosIds.length} ARTICLE(S) EN Ruptures de stock` : `✕ TICKET #${oid} ANNULÉ (CAISSE NOTIFIÉE)`);
      } catch (e) {
        showKdsToast('ERREUR ANNULATION : ' + e.message);
      }
    }

    async function fetchKdsConfig() {
      try {
        const res = await fetch('/api/tenant/config');
        if (res.ok) kdsTenantConfig = await res.json();
      } catch (e) {}
    }

    // Initialisation
    ensureKdsSession().finally(() => {
      fetchKdsConfig().then(() => {
        fetchServiceState();
        fetchRecipes();
        fetchOrders();
      });
    });
  

// === Délégation d'événements CSP stricte (0 attribut HTML on*=) ===
document.addEventListener('click', (e) => {
  const bd = e.target.closest('[data-kds-backdrop]');
  if (bd && e.target === bd) {
    if (bd.dataset.kdsBackdrop === 'recipe') closeRecipeModal();
    return;
  }
  const el = e.target.closest('[data-kds-act]');
  if (!el) return;
  const act = el.dataset.kdsAct;
  const oid = Number(el.dataset.oid || 0);
  const idx = Number(el.dataset.idx || 0);
  const val = el.dataset.val || '';
  if (act === 'set-station') setStation(val);
  else if (act === 'set-kfilter') setKitchenStationFilter(val);
  else if (act === 'adj-prep') kdsAdjustPrepTime(Number(val));
  else if (act === 'undo') undoLastAction();
  else if (act === 'toggle-sound') toggleSound();
  else if (act === 'fullscreen') toggleFullScreen();
  else if (act === 'toggle-allday') toggleAllDaySidebar();
  else if (act === 'toggle-online') kdsToggleOnlineOrders();
  else if (act === 'close-recipe') closeRecipeModal();
  else if (act === 'toggle-line') toggleKdsLineDone(oid, idx);
  else if (act === 'open-recipe') openRecipeModal(oid, idx);
  else if (act === 'change-stage') changeStage(oid, el.dataset.stage || '');
  else if (act === 'dismiss-cancelled') dismissCancelledKdsCard(oid);
  else if (act === 'print-80mm') printThermal80mm(oid);
  else if (act === 'toggle-priority') toggleKdsPriority(oid);
  else if (act === 'toggle-pause') toggleKdsPause(oid);
  else if (act === 'open-cancel') openKdsCancelModal(oid);
  else if (act === 'close-cancel') closeKdsCancelModal();
  else if (act === 'submit-cancel') submitKdsCancel(val);
  else if (act === 'ring-buzzer') ringBuzzerKds(oid, el);
});
