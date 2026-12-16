(function () {
  const params = new URLSearchParams(window.location.search);
  const tenantId = (params.get('tenant') || window.PH_TENANT_ID || 'default').trim() || 'default';
  let currentOrderId = (params.get('order') || params.get('id') || '').replace(/^#/, '').trim();
  if (!currentOrderId) {
    try { currentOrderId = localStorage.getItem('ph_last_tracked_order_' + tenantId) || localStorage.getItem('ph_last_tracked_order') || ''; } catch (e) {}
  }

  const searchSec = document.getElementById('tr-search-section');
  const orderSec = document.getElementById('tr-order-section');
  const errBox = document.getElementById('tr-error-box');
  const inp = document.getElementById('tr-order-input');

  function esc(s) { return String(s || '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m])); }
  function fmtEur(v) { return (parseFloat(v || 0) || 0).toFixed(2).replace('.', ',') + ' €'; }

  function updateRestaurantActions() {
    const cfg = window.__PH_ACTIVE_THEME_CFG__ || {};
    const wl = window.pizzaHubBranding || {};
    const wpUrl = String(cfg.wp_url || wl.wp_url || '').trim();
    const brandLink = document.getElementById('tr-brand-link');
    const newOrderBtn = document.getElementById('tr-back-btn');
    const fromKiosk = params.get('from') === 'kiosk' || /\/kiosk/i.test(document.referrer || '');
    const newOrderUrl = fromKiosk
      ? ('/kiosk.html?tenant=' + encodeURIComponent(tenantId))
      : (/^https?:\/\//i.test(wpUrl)
        ? (wpUrl.replace(/\/+$/, '') + '/commander/')
        : ('/app.html?tenant=' + encodeURIComponent(tenantId)));
    if (newOrderBtn) {
      newOrderBtn.href = newOrderUrl;
      newOrderBtn.style.display = 'inline-flex';
    }
    if (/^https?:\/\//i.test(wpUrl)) {
      if (brandLink) brandLink.href = wpUrl;
    } else if (brandLink) {
      brandLink.removeAttribute('href');
    }
    const addr = cfg.address || wl.address || '';
    const phone = cfg.phone || wl.phone || '';
    const hours = cfg.hours || wl.hours || '';
    if (addr) document.getElementById('tr-resto-address').textContent = addr;
    if (hours) document.getElementById('tr-resto-hours').textContent = hours;
    const mapsBtn = document.getElementById('tr-maps-btn');
    if (mapsBtn) {
      if (addr) { mapsBtn.href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(addr); mapsBtn.style.display = 'inline-flex'; }
      else mapsBtn.style.display = 'none';
    }
    const telHref = phone ? ('tel:' + phone.replace(/\s+/g, '')) : '';
    ['tr-phone-btn', 'tr-cancel-call-btn'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      if (telHref) { el.href = telHref; el.style.display = 'inline-flex'; }
      else el.style.display = 'none';
    });
  }
  window.addEventListener('pizza-hub:branding', updateRestaurantActions);
  setTimeout(updateRestaurantActions, 600);

  function renderOrder(o) {
    searchSec.classList.add('tr-hidden');
    orderSec.classList.remove('tr-hidden');
    errBox.classList.add('tr-hidden');

    const num = String(o.order_number || o.id);
    document.getElementById('tr-order-title').textContent = 'Commande #' + num;
    const modeLabel = o.table_number ? ('Table ' + o.table_number) : (o.service || 'À emporter');
    document.getElementById('tr-order-meta').textContent = modeLabel + (o.client_name ? (' • ' + o.client_name) : '');

    const buzPill = document.getElementById('tr-buzzer-pill');
    const buzRingBox = document.getElementById('tr-buzzer-ring-box');
    const bip = String(o.bipper_number || '').trim();
    if (buzPill) {
      if (bip) {
        buzPill.textContent = '🔔 Bipeur #' + bip;
        buzPill.classList.remove('tr-hidden');
      } else {
        buzPill.classList.add('tr-hidden');
      }
    }

    const lc = String(o.lifecycle_status || '').toUpperCase();
    const stage = String(o.kds_stage || o.stage || 'prep').toLowerCase();
    const isAwaiting = lc === 'AWAITING_PAYMENT' || stage === 'awaiting_payment';
    const isCancelled = lc === 'CANCELLED' || o.status === 'cancelled';
    const isReady = !isCancelled && !isAwaiting && (stage === 'ready' || stage === 'completed' || lc === 'READY' || lc === 'COMPLETED');
    const isPrep = !isCancelled && !isAwaiting && !isReady && (stage === 'oven' || stage === 'prep' || lc === 'PREPARING' || lc === 'NEW');

    const badge = document.getElementById('tr-status-badge');
    const awaitingBox = document.getElementById('tr-awaiting-box');
    const cancelBox = document.getElementById('tr-cancelled-box');
    const timeline = document.getElementById('tr-timeline');

    awaitingBox.style.display = isAwaiting ? 'block' : 'none';
    cancelBox.style.display = isCancelled ? 'block' : 'none';
    timeline.style.display = (isAwaiting || isCancelled) ? 'none' : 'grid';

    if (isAwaiting) {
      badge.className = 'tr-badge tr-badge--warn';
      badge.textContent = 'À régler au comptoir';
      document.getElementById('tr-awaiting-msg').textContent = `Présentez le numéro #${num} en caisse pour lancer la préparation.`;
    } else if (isCancelled) {
      badge.className = 'tr-badge tr-badge--cancel';
      badge.textContent = 'Annulée';
      document.getElementById('tr-cancelled-msg').textContent = o.cancel_reason
        ? `Votre commande a été annulée (${o.cancel_reason}). N'hésitez pas à nous appeler pour toute précision.`
        : 'Votre commande a été annulée. N\'hésitez pas à nous appeler pour toute précision.';
    } else if (isReady) {
      badge.className = 'tr-badge tr-badge--ok';
      badge.textContent = stage === 'completed' ? 'Remise — Bon appétit !' : 'Prête !';
    } else {
      badge.className = 'tr-badge';
      badge.textContent = stage === 'oven' ? 'En préparation' : 'Validée';
    }

    const s1 = document.getElementById('tr-step-1');
    const s2 = document.getElementById('tr-step-2');
    const s3 = document.getElementById('tr-step-3');
    [s1, s2, s3].forEach(el => { el.className = 'tr-step'; });
    if (isReady) {
      s1.classList.add('is-done'); s2.classList.add('is-done'); s3.classList.add('is-done');
    } else if (stage === 'oven') {
      s1.classList.add('is-done'); s2.classList.add('is-active');
    } else if (isPrep) {
      s1.classList.add('is-active');
    }

    const items = Array.isArray(o.items) && o.items.length ? o.items : (Array.isArray(o.line_items) ? o.line_items : []);
    document.getElementById('tr-items-list').innerHTML = items.map(it => {
      const sub = [it.format || it.size, it.crust, it.menu_tier, it.menu_side, it.menu_drink, it.note].filter(Boolean).join(' • ');
      return `<li>
        <div>
          <strong>${Number(it.quantity || 1)}× ${esc(it.name)}</strong>
          ${sub ? `<div style="font-size:12.5px;color:var(--ph-text-muted,#64748B);margin-top:2px;">${esc(sub)}</div>` : ''}
        </div>
        <strong style="font-variant-numeric:tabular-nums;white-space:nowrap;">${fmtEur(it.total || it.price)}</strong>
      </li>`;
    }).join('');
    document.getElementById('tr-order-total').textContent = fmtEur(o.total);
    if (buzRingBox) {
      const showRing = Boolean(bip && (isReady || o.buzzer_rang_at));
      buzRingBox.classList.toggle('tr-hidden', !showRing);
      if (showRing) {
        const rt = document.getElementById('tr-buzzer-ring-title');
        if (rt) rt.textContent = `🔔 Bipeur #${bip} — Votre commande est prête au comptoir !`;
      }
    }
    const gCard = document.getElementById('tr-google-review-card');
    const gBtn = document.getElementById('tr-google-review-btn');
    const gInc = document.getElementById('tr-google-incentive');
    const gStars = document.getElementById('tr-google-stars');
    const revUrl = String(o.google_review_url || window.pizzaHubBranding?.google_review_url || '').trim();
    if (gCard && gBtn) {
      if (isReady && /^https:\/\//i.test(revUrl)) {
        const wasHidden = gCard.classList.contains('tr-hidden');
        gBtn.href = revUrl;
        if (gInc && o.google_review_incentive) gInc.textContent = o.google_review_incentive;
        if (gStars && window.PHMotion?.renderAnimatedFiveStars && wasHidden) {
          gStars.innerHTML = window.PHMotion.renderAnimatedFiveStars();
        }
        gCard.classList.remove('tr-hidden');
        if (wasHidden && window.PHMotion?.revealSpringCard) window.PHMotion.revealSpringCard(gCard);
      } else {
        gCard.classList.add('tr-hidden');
      }
    }
    const loyPhone = String(o.loyalty_phone || o.customer_phone || (o.billing && o.billing.phone) || '').trim();
    if (loyPhone && !window.__trLoyaltyLoadedFor) {
      window.__trLoyaltyLoadedFor = loyPhone;
      fetch('/api/loyalty/' + encodeURIComponent(loyPhone) + '?tenant=' + encodeURIComponent(tenantId))
        .then(r => r.ok ? r.json() : null)
        .then(d => {
          if (!d || !d.enabled) return;
          const card = document.getElementById('tr-loyalty-card');
          const ptsEl = document.getElementById('tr-loy-points');
          const stEl = document.getElementById('tr-loy-status');
          const codeEl = document.getElementById('tr-loy-code');
          const qrEl = document.getElementById('tr-loy-qr');
          if (!card) return;
          if (ptsEl) ptsEl.textContent = String(d.points || 0) + ' pts';
          if (stEl) {
            stEl.textContent = d.can_redeem
              ? ('Récompense prête : -' + Number(d.reward_value_eur || 5).toFixed(2).replace('.', ',') + ' €')
              : ('Encore ' + (d.points_missing || 0) + ' pts pour -' + Number(d.reward_value_eur || 5).toFixed(2).replace('.', ',') + ' €');
          }
          const mc = String(d.member_code || '0000');
          if (codeEl) codeEl.textContent = mc.split('').join(' ');
          if (qrEl) {
            const qrUrl = window.location.origin + '/app.html?tenant=' + encodeURIComponent(tenantId) + '&loyalty_code=' + encodeURIComponent(mc);
            qrEl.src = 'https://api.qrserver.com/v1/create-qr-code/?size=160x160&margin=4&data=' + encodeURIComponent(qrUrl);
          }
          card.classList.remove('tr-hidden');
        })
        .catch(() => {});
    }

    updateRestaurantActions();
  }

  async function loadOrder(id) {
    const clean = String(id || '').replace(/^#/, '').trim();
    if (!clean) return;
    currentOrderId = clean;
    try {
      const res = await fetch('/api/orders/' + encodeURIComponent(clean) + '/track?tenant=' + encodeURIComponent(tenantId));
      if (!res.ok) throw new Error('not_found');
      const data = await res.json();
      try { localStorage.setItem('ph_last_tracked_order_' + tenantId, clean); } catch (e) {}
      renderOrder(data);
    } catch (e) {
      orderSec.classList.add('tr-hidden');
      searchSec.classList.remove('tr-hidden');
      errBox.classList.remove('tr-hidden');
    }
  }

  document.getElementById('tr-search-form').addEventListener('submit', function (e) {
    e.preventDefault();
    if (inp.value.trim()) loadOrder(inp.value.trim());
  });
  document.getElementById('tr-change-order-btn').addEventListener('click', function () {
    orderSec.classList.add('tr-hidden');
    searchSec.classList.remove('tr-hidden');
    inp.value = '';
    inp.focus();
  });

  if (typeof io === 'function') {
    const sock = io({ transports: ['websocket', 'polling'], query: { tenant: tenantId } });
    ['kds_stage_changed', 'order:updated', 'order:paid', 'order:cancelled', 'order:modified', 'order:status_changed', 'buzzer:ring'].forEach(evt => {
      sock.on(evt, (p) => {
        if (!currentOrderId) return;
        const oid = String(p?.id || p?.order_id || p?.order?.id || '');
        if (!oid || oid === String(currentOrderId)) {
          if (evt === 'buzzer:ring' && navigator.vibrate) {
            try { navigator.vibrate([200, 100, 200]); } catch (_e) {}
          }
          loadOrder(currentOrderId);
        }
      });
    });
  }
  setInterval(() => { if (currentOrderId && !orderSec.classList.contains('tr-hidden')) loadOrder(currentOrderId); }, 10000);

  updateRestaurantActions();
  if (currentOrderId) {
    inp.value = currentOrderId;
    loadOrder(currentOrderId);
  }
})();
