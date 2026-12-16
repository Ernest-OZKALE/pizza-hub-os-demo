
    const SVG_CHECK = '<svg class="w-4 h-4 inline-block mr-1 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>';
    const SVG_EXCL = '<svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="square"><circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>';
    const KIOSK_TENANT_ID = new URLSearchParams(window.location.search).get('tenant') || window.PH_TENANT_ID || 'default';
    const socket = io({ query: { tenant: KIOSK_TENANT_ID, module: 'kiosk' }, transports: ['websocket', 'polling'] });
    window.__phSocket = socket;
    if (window.pizzaHubBindBrandingSocket) window.pizzaHubBindBrandingSocket(socket);
    let catalog = [], cart = [], cartBundles = {}, orderType = 'Sur Place';
    let confirmModalCallback = null;
    let currentCustomProd = null;
    let customStep = 0;
    let customState = {
      inMenuSolo: false,
      soloDrinkId: null,
      soloDessertId: null,
      size: null,
      crust: null,
      base: null,
      removals: [],
      extras: [],
      extraSauces: [],
      note: ''
    };
    let customModalCallback = null;
    let customSkipMenuStep = false;
    let currentSideProd = null;
    let sideState = { includedSauce: 'Huile pimentée', extraSauces: [] };
    let formulaState = null;
    let isProcessingOrder = false;
    let activeCategory = 'featured';
    let activeTag = null;
    let paymentResetTimer = null;
    let confirmCountdownInterval = null;
    let inactivityIdleTimer = null;
    let inactivityCountdownInterval = null;
    let selectedPaymentMethod = 'kiosk_nfc';
    let selectedPaymentTitle = 'Carte Bancaire (TPE)';
    let toastTimer = null;

    const CATEGORY_TITLES = {
      'featured': 'NOS INCONTOURNABLES',
      'menus-box': 'MENUS & BOX',
      'pizzas': 'PIZZAS',
      'burgers-smash': 'BURGERS SMASH',
      'sides-entrees': 'SIDES & ENTRÉES',
      'desserts': 'DESSERTS',
      'boissons': 'BOISSONS'
    };

    const PIZZA_FORMATS = [
      { id: '31cm', name: 'M - 31cm', desc: 'Format standard', extra: 0 },
      { id: '36cm', name: 'L - 36cm', desc: 'Grand format', extra: 3.00 }
    ];

    const PIZZA_CRUSTS = [
      { id: 'napo', name: 'Pâte Napolitaine', desc: 'Bord épais alvéolé 48h', extra: 0 },
      { id: 'fine', name: 'Fine Croustillante', desc: 'Légère & croquante', extra: 0 },
      { id: 'farci', name: 'Bord Farci Fromage', desc: 'Cœur fondant mozzarella', extra: 2.50 }
    ];

    const PIZZA_BASES = [
      { id: 'tomate', name: 'Tomate', tag: 'CLASSIQUE', extra: 0 },
      { id: 'creme', name: 'Crème fraîche', tag: 'DOUCE', extra: 0 }
    ];

    const PIZZA_REMOVALS = [
      'Sans oignons',
      'Sans olives',
      'Sans champignons',
      'Sans roquette',
      'Sans fromage'
    ];

    const PIZZA_SUPPLEMENTS = [
      {
        group: 'SUPPLÉMENTS PIZZA (100 % SANS PORC)',
        items: [
          { name: 'Burrata', price: 3.50 },
          { name: 'Roquette', price: 1.00 },
          { name: 'Œuf', price: 1.20 },
          { name: 'Champignons', price: 1.00 },
          { name: 'Olives', price: 1.00 },
          { name: 'Gorgonzola', price: 1.80 }
        ]
      }
    ];

    const QUICK_NOTES = ['Bien cuite', 'Non coupée', 'Peu cuite'];
    const SIDE_INCLUDED_SAUCES = ['Huile pimentée', 'Sauce Blanche', 'Algérienne', 'Samouraï', 'Biggy', 'Ketchup / Mayo'];
    const PANUOZZO_SAUCES = ['Sauce Blanche', 'Algérienne', 'Samouraï', 'Biggy', 'Harissa', 'Ketchup / Mayo'];
    const PANUOZZO_REMOVALS = ['Sans crudités', 'Sans oignons', 'Sans tomates', 'Sans salade', 'Sans fromage'];
    const PANUOZZO_EXTRAS = [
      { name: 'Cheddar', price: 1.50 },
      { name: 'Boursin', price: 1.50 },
      { name: 'Burrata', price: 3.00 },
      { name: 'Double Poulet', price: 2.50 },
      { name: 'Double Steak Bœuf', price: 2.50 },
      { name: 'Œuf', price: 1.20 }
    ];
    const MILKSHAKE_FLAVORS = ['Vanille', 'Oreo', 'Fraise', 'Chocolat', 'Bueno'];
    let currentPanProd = null;
    let panModalCallback = null;
    let panState = { sauce: 'Sauce Blanche', removals: [], extras: [] };
    let currentMsProd = null;
    let msState = { flavor: 'Vanille', chantilly: 'Avec Chantilly' };
    const FALLBACK_EXTRA_SAUCES = [
      { name: 'Huile Pimentée Maison', price: 1.00 },
      { name: 'Sauce Blanche Herbes', price: 1.20 },
      { name: 'Sauce Truffe', price: 2.00 },
      { name: 'Miel Épicé', price: 1.50 }
    ];

    function normText(str) {
      return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    }

    function escapeHtml(str) {
      return String(str || '').replace(/[&<>"']/g, (ch) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[ch]));
    }

    function safeImgUrl(u) {
      const s = String(u || '').trim();
      return (/^https?:\/\//i.test(s) || (s.startsWith('/') && !s.startsWith('//'))) ? s : '';
    }

    function decodeHtmlEntities(str) {
      const txt = document.createElement('textarea');
      txt.innerHTML = String(str || '');
      return txt.value;
    }

    function stripHtml(html) {
      return String(html || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
    }

    function triggerCartPulse() {
      const fab = document.getElementById('cart-fab-btn');
      if (!fab) return;
      fab.classList.remove('cart-pulsing');
      void fab.offsetWidth;
      fab.classList.add('cart-pulsing');
    }

    function fmtEurKiosk(n) {
      return Number(n || 0).toFixed(2).replace('.', ',') + ' €';
    }

    function showToast(msg, imgUrl) {
      triggerCartPulse();
      if (window.PHMotion && typeof window.PHMotion.toast === 'function') {
        window.PHMotion.toast(msg, { image: imgUrl || '', type: 'success', duration: 2400 });
        return;
      }
      const box = document.getElementById('kiosk-toast');
      const txt = document.getElementById('kiosk-toast-text');
      if (!box || !txt) return;
      txt.innerText = msg;
      box.classList.remove('hidden');
      box.classList.add('flex');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        box.classList.add('hidden');
        box.classList.remove('flex');
      }, 2200);
    }

    function openConfirmModal({ title, message, confirmLabel, onConfirm }) {
      const modal = document.getElementById('modal-confirm');
      const titleEl = document.getElementById('confirm-modal-title');
      const msgEl = document.getElementById('confirm-modal-message');
      const okBtn = document.getElementById('confirm-modal-ok');
      if (!modal || !okBtn) return;
      if (titleEl) titleEl.innerText = title || "CONFIRMER L'ACTION";
      if (msgEl) msgEl.innerText = message || 'VOULEZ-VOUS CONFIRMER CETTE OPÉRATION ?';
      okBtn.innerText = confirmLabel || 'CONFIRMER';
      confirmModalCallback = typeof onConfirm === 'function' ? onConfirm : null;
      okBtn.onclick = () => {
        const cb = confirmModalCallback;
        closeConfirmModal();
        if (cb) cb();
      };
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }

    function closeConfirmModal() {
      const modal = document.getElementById('modal-confirm');
      confirmModalCallback = null;
      if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
      }
    }

    function requestBackToSplash() {
      if (cart.length === 0) {
        showSplashScreen();
        return;
      }
      openConfirmModal({
        title: 'ANNULER LA COMMANDE ?',
        message: 'RETOURNER À L\'ACCUEIL VIDERA VOTRE TICKET PANIER ACTUEL.',
        confirmLabel: 'OUI, ANNULER',
        onConfirm: () => {
          cart = [];
          cartBundles = {};
          clearCartInlineError();
          clearCartNetworkError();
          renderCart();
          showSplashScreen();
        }
      });
    }

    function requestClearCart() {
      if (cart.length === 0) return;
      openConfirmModal({
        title: 'VIDER LE PANIER ?',
        message: 'TOUS LES ARTICLES DE VOTRE TICKET SERONT SUPPRIMÉS.',
        confirmLabel: 'VIDER LE PANIER',
        onConfirm: () => {
          cart = [];
          cartBundles = {};
          clearCartInlineError();
          clearCartNetworkError();
          renderCart();
          showToast('PANIER VIDÉ');
        }
      });
    }

    function showInlineError(groupElId, message) {
      const el = document.getElementById(groupElId);
      if (!el) return false;
      el.classList.add('field-group-error');
      el.classList.remove('error-shake');
      void el.offsetWidth;
      el.classList.add('error-shake');

      let banner = el.querySelector(':scope > .inline-error-banner');
      if (!banner) {
        banner = document.createElement('div');
        banner.className = 'inline-error-banner bg-[#D62828] text-[#FFFFFF] rounded-xl px-4 py-2.5 mb-3 flex items-center gap-2 text-xs font-bold shadow-sm';
        el.insertBefore(banner, el.firstChild);
      }
      banner.innerHTML = `${SVG_EXCL}<span>${escapeHtml(message)}</span>`;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return false;
    }

    function clearInlineError(groupElId) {
      const el = document.getElementById(groupElId);
      if (!el) return;
      el.classList.remove('field-group-error', 'error-shake');
      const banner = el.querySelector(':scope > .inline-error-banner');
      if (banner) banner.remove();
    }

    function clearAllInlineErrors(rootEl) {
      if (!rootEl) return;
      rootEl.querySelectorAll('.field-group-error').forEach(node => node.classList.remove('field-group-error', 'error-shake'));
      rootEl.querySelectorAll('.inline-error-banner').forEach(node => node.remove());
    }

    function isSplashVisible() {
      const s = document.getElementById('splash-screen');
      return s && !s.classList.contains('hidden');
    }

    function clearAllInactivityTimers() {
      if (inactivityIdleTimer) { clearTimeout(inactivityIdleTimer); inactivityIdleTimer = null; }
      if (inactivityCountdownInterval) { clearInterval(inactivityCountdownInterval); inactivityCountdownInterval = null; }
    }

    function dismissInactivityModal() {
      const m = document.getElementById('modal-inactivity');
      if (m) {
        m.classList.add('hidden');
        m.classList.remove('flex');
      }
      clearAllInactivityTimers();
      resetInactivityTimer();
    }

    function openInactivityWarning() {
      if (isSplashVisible() || isProcessingOrder) return;
      const m = document.getElementById('modal-inactivity');
      const countEl = document.getElementById('inactivity-countdown');
      const barEl = document.getElementById('inactivity-bar');
      if (!m) return;

      let left = 10;
      if (countEl) countEl.innerText = String(left);
      if (barEl) barEl.style.width = '100%';
      m.classList.remove('hidden');
      m.classList.add('flex');

      if (inactivityCountdownInterval) clearInterval(inactivityCountdownInterval);
      inactivityCountdownInterval = setInterval(() => {
        left -= 1;
        if (countEl) countEl.innerText = String(Math.max(0, left));
        if (barEl) barEl.style.width = `${Math.max(0, (left / 10) * 100)}%`;
        if (left <= 0) {
          performInactivityAutoReset();
        }
      }, 1000);
    }

    function performInactivityAutoReset() {
      clearAllInactivityTimers();
      closeKioskWiz();
      closeCustomModal();
      closeSideModal();
      closePanuozzoModal();
      closeMilkshakeModal();
      closeFormulaModal();
      closeCartDrawer();
      closeUpsellModal();
      closePaymentMethodModal();
      document.body.classList.remove('kiosk-pmr-mode');
      updatePmrBtnUI();
      const m = document.getElementById('modal-inactivity');
      if (m) {
        m.classList.add('hidden');
        m.classList.remove('flex');
      }
      cart = [];
      cartBundles = {};
      kioskPromo = { code: '', discount: 0, labels: [] };
      kioskLoyalty = { phone: '', points: 0, can_redeem: false, redeem: false, reward_value: 5 };
      renderCart();
      setCategoryFilter('featured');
      if (activeTag) toggleTagFilter(activeTag);
      showSplashScreen();
    }

    function resetInactivityTimer() {
      if (isSplashVisible() || isProcessingOrder) return;
      const warnOpen = document.getElementById('modal-inactivity') && !document.getElementById('modal-inactivity').classList.contains('hidden');
      if (warnOpen) return;
      if (inactivityIdleTimer) clearTimeout(inactivityIdleTimer);
      inactivityIdleTimer = setTimeout(() => {
        openInactivityWarning();
      }, 90000);
    }

    ['pointerdown', 'keydown', 'touchstart', 'click'].forEach((evt) => {
      document.addEventListener(evt, () => resetInactivityTimer(), { passive: true });
    });

    // =========================================================================
    // ATTRACT SCREEN KEN BURNS CAROUSEL + ÉTAPE 1 MODE DE SERVICE + MODE PMR
    // =========================================================================
    const ATTRACT_CAPTIONS = [
      '🍔 Burgers Smash Bœuf • En Menu dès +3,50 €',
      '🍕 Pizzas Napolitaines 450°C • Pâte maturée 48h',
      '🎁 Menus & Box à partager • Fait Minute',
      '🍨 Desserts Gourmands & Milkshakes Minute'
    ];
    let attractSlideIdx = 0;
    let attractCarouselTimer = null;
    let servicePickLock = false;

    function startAttractCarousel() {
      if (attractCarouselTimer) clearInterval(attractCarouselTimer);
      attractCarouselTimer = setInterval(() => {
        if (!isSplashVisible()) return;
        const slides = document.querySelectorAll('#attract-carousel .attract-slide');
        if (!slides.length) return;
        slides[attractSlideIdx]?.classList.remove('is-active');
        attractSlideIdx = (attractSlideIdx + 1) % slides.length;
        const nextSlide = slides[attractSlideIdx];
        if (nextSlide) {
          // Relance proprement l'animation Ken Burns
          const img = nextSlide.querySelector('img');
          if (img) { img.style.animation = 'none'; void img.offsetWidth; img.style.animation = ''; }
          nextSlide.classList.add('is-active');
        }
        const cap = document.getElementById('attract-slide-caption');
        if (cap) cap.textContent = ATTRACT_CAPTIONS[attractSlideIdx % ATTRACT_CAPTIONS.length];
        document.querySelectorAll('#attract-dots span').forEach((d, idx) => {
          d.className = idx === attractSlideIdx ? 'w-8 h-1.5 rounded-full bg-[#FFFFFF] transition-all' : 'w-2.5 h-1.5 rounded-full bg-white/40 transition-all';
        });
      }, 6500);
    }

    function openServiceModeScreen() {
      servicePickLock = false;
      document.getElementById('splash-screen').classList.add('hidden');
      const svc = document.getElementById('service-mode-screen');
      if (svc) {
        svc.classList.remove('hidden');
        svc.classList.add('flex');
      }
      ['dine', 'take'].forEach(k => {
        const card = document.getElementById('svc-card-' + k);
        const chk = document.getElementById('svc-check-' + k);
        if (card) card.classList.remove('!border-[#16A34A]', '!bg-[#F0FDF4]');
        if (chk) { chk.classList.add('hidden'); chk.classList.remove('flex', 'ph-check-pop'); }
      });
      resetInactivityTimer();
    }

    function pickServiceModeAnimated(mode, cardEl) {
      if (servicePickLock) return;
      servicePickLock = true;
      const isDine = normText(mode).includes('place');
      const chk = document.getElementById(isDine ? 'svc-check-dine' : 'svc-check-take');
      if (cardEl) cardEl.classList.add('!border-[#16A34A]', '!bg-[#F0FDF4]');
      if (chk) {
        chk.classList.remove('hidden');
        chk.classList.add('flex', 'ph-check-pop');
      }
      setTimeout(() => {
        servicePickLock = false;
        startKioskOrder(mode);
      }, 260);
    }

    let cornerLoyaltyActiveMode = 'phone';
    window.__PH_KIOSK_LOYALTY_MODES__ = { phone: true, code: true, email: true, qr: true };

    function setCornerLoyaltyMode(mode) {
      const modes = window.__PH_KIOSK_LOYALTY_MODES__ || { phone: true, code: true, email: true, qr: true };
      const allowed = ['phone', 'code', 'email', 'qr'].filter(k => modes[k] !== false);
      if (!allowed.length) return;
      cornerLoyaltyActiveMode = allowed.includes(mode) ? mode : allowed[0];

      document.querySelectorAll('#kiosk-loy-method-tabs [data-loy-mode]').forEach(btn => {
        const m = btn.getAttribute('data-loy-mode');
        const isAllowed = allowed.includes(m);
        btn.style.display = isAllowed ? '' : 'none';
        const active = m === cornerLoyaltyActiveMode;
        btn.style.setProperty('background', active ? '#141416' : 'transparent', 'important');
        btn.style.setProperty('color', active ? '#FFFFFF' : '#52525B', 'important');
      });
      const tabsWrap = document.getElementById('kiosk-loy-method-tabs');
      if (tabsWrap) {
        tabsWrap.style.gridTemplateColumns = `repeat(${allowed.length}, minmax(0, 1fr))`;
        tabsWrap.style.display = allowed.length <= 1 ? 'none' : 'grid';
      }

      const paneNum = document.getElementById('kiosk-loy-pane-num');
      const paneEmail = document.getElementById('kiosk-loy-pane-email');
      const paneQr = document.getElementById('kiosk-loy-pane-qr');
      const subBtn = document.getElementById('kiosk-welcome-loy-submit');
      const numInp = document.getElementById('kiosk-welcome-loy-input');

      if (paneNum) paneNum.classList.toggle('hidden', cornerLoyaltyActiveMode !== 'phone' && cornerLoyaltyActiveMode !== 'code');
      if (paneEmail) paneEmail.classList.toggle('hidden', cornerLoyaltyActiveMode !== 'email');
      if (paneQr) paneQr.classList.toggle('hidden', cornerLoyaltyActiveMode !== 'qr');
      if (subBtn) subBtn.classList.toggle('hidden', cornerLoyaltyActiveMode === 'qr');

      if (numInp) {
        numInp.placeholder = cornerLoyaltyActiveMode === 'code' ? 'Code 4 à 6 chiffres' : '06 12 34 56 78';
      }
      if (cornerLoyaltyActiveMode === 'qr') {
        const wrap = document.getElementById('kiosk-loy-qr-img-wrap');
        if (wrap && !wrap.dataset.rendered) {
          const qrTarget = window.location.origin + '/app.html?tenant=' + encodeURIComponent(KIOSK_TENANT_ID) + '&loyalty=1';
          wrap.innerHTML = `<img src="https://api.qrserver.com/v1/create-qr-code/?size=150x150&margin=4&data=${encodeURIComponent(qrTarget)}" alt="QR Compte Fidélité" style="width:136px;height:136px;display:block;border-radius:6px;">`;
          wrap.dataset.rendered = '1';
        }
      }
    }

    function syncCornerLoyaltyVisibility(resetInput) {
      const box = document.getElementById('kiosk-loyalty-corner');
      if (!box) return;
      const modes = window.__PH_KIOSK_LOYALTY_MODES__ || { phone: true, code: true, email: true, qr: true };
      const hasAnyMode = ['phone', 'code', 'email', 'qr'].some(k => modes[k] !== false);
      const enabled = window.__PH_KIOSK_WELCOME_LOYALTY__ !== false && hasAnyMode;
      const appVisible = !document.getElementById('kiosk-app')?.classList.contains('hidden');
      box.classList.toggle('hidden', !enabled || !appVisible);
      if (enabled) setCornerLoyaltyMode(cornerLoyaltyActiveMode);
      if (resetInput) {
        const inp = document.getElementById('kiosk-welcome-loy-input');
        const emailInp = document.getElementById('kiosk-welcome-loy-email');
        const fb = document.getElementById('kiosk-welcome-loy-fb');
        const panel = document.getElementById('kiosk-loy-corner-panel');
        const pill = document.getElementById('kiosk-loy-corner-pill');
        const pillTxt = document.getElementById('kiosk-loy-pill-text');
        if (inp) inp.value = '';
        if (emailInp) emailInp.value = '';
        if (fb) { fb.classList.add('hidden'); fb.innerHTML = ''; }
        if (panel) panel.classList.remove('hidden');
        if (pill) pill.classList.add('hidden');
        if (pillTxt) pillTxt.textContent = 'Compte fidélité';
      }
    }

    function startKioskOrder(mode) {
      selectType(mode);
      document.getElementById('splash-screen').classList.add('hidden');
      const svc = document.getElementById('service-mode-screen');
      if (svc) { svc.classList.add('hidden'); svc.classList.remove('flex'); }
      const app = document.getElementById('kiosk-app');
      app.classList.remove('hidden');
      app.classList.add('flex', 'ph-screen-enter');
      syncCornerLoyaltyVisibility(false);
      requestAnimationFrame(() => moveCategoryActivePill(activeCategory));
      resetInactivityTimer();
    }

    (function bindCornerLoyaltyWidget() {
      const inp = document.getElementById('kiosk-welcome-loy-input');
      const emailInp = document.getElementById('kiosk-welcome-loy-email');
      const fb = document.getElementById('kiosk-welcome-loy-fb');
      const subBtn = document.getElementById('kiosk-welcome-loy-submit');
      const keypad = document.getElementById('kiosk-welcome-keypad');
      const minBtn = document.getElementById('kiosk-loy-corner-min');
      const pillBtn = document.getElementById('kiosk-loy-corner-pill');
      const pillTxt = document.getElementById('kiosk-loy-pill-text');
      const panel = document.getElementById('kiosk-loy-corner-panel');
      const tabsWrap = document.getElementById('kiosk-loy-method-tabs');
      const domWrap = document.getElementById('kiosk-loy-email-domains');

      if (tabsWrap) {
        tabsWrap.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-loy-mode]');
          if (!btn) return;
          setCornerLoyaltyMode(btn.getAttribute('data-loy-mode'));
          if (fb) fb.classList.add('hidden');
        });
      }

      if (domWrap && emailInp) {
        domWrap.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-email-dom]');
          if (!btn) return;
          const dom = btn.getAttribute('data-email-dom') || '';
          const cur = (emailInp.value || '').trim().split('@')[0];
          emailInp.value = cur + dom;
          emailInp.focus();
          updatePillSummary();
        });
      }

      function updatePillSummary() {
        if (!pillTxt) return;
        if (kioskLoyalty && kioskLoyalty.phone) {
          pillTxt.textContent = 'Fidélité : ' + (kioskLoyalty.points || 0) + ' pts';
        } else if (cornerLoyaltyActiveMode === 'email' && emailInp && emailInp.value.trim()) {
          pillTxt.textContent = 'Fidélité : ' + emailInp.value.trim();
        } else if (inp && inp.value.trim()) {
          pillTxt.textContent = 'Fidélité : ' + inp.value.trim();
        } else {
          pillTxt.textContent = 'Compte fidélité';
        }
      }

      if (minBtn && panel && pillBtn) {
        minBtn.addEventListener('click', () => {
          panel.classList.add('hidden');
          pillBtn.classList.remove('hidden');
          updatePillSummary();
        });
      }
      if (pillBtn && panel) {
        pillBtn.addEventListener('click', () => {
          pillBtn.classList.add('hidden');
          panel.classList.remove('hidden');
        });
      }

      if (keypad && inp) {
        keypad.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-kiosk-loy-key]');
          if (!btn) return;
          const k = btn.getAttribute('data-kiosk-loy-key');
          let digits = (inp.value || '').replace(/\D/g, '');
          const maxLen = cornerLoyaltyActiveMode === 'code' ? 6 : 12;
          if (k === 'clear') digits = '';
          else if (k === 'back') digits = digits.slice(0, -1);
          else if (digits.length < maxLen) digits += k;
          inp.value = cornerLoyaltyActiveMode === 'code' ? digits : digits.replace(/(\d{2})(?=\d)/g, '$1 ').trim();
          if (fb) fb.classList.add('hidden');
          updatePillSummary();
        });
      }

      if (subBtn) {
        subBtn.addEventListener('click', async () => {
          let raw = '';
          if (cornerLoyaltyActiveMode === 'email') {
            raw = (emailInp?.value || '').trim();
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(raw)) {
              if (fb) {
                fb.className = 'mb-2 text-center text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C]';
                fb.textContent = 'Saisissez une adresse email valide.';
                fb.classList.remove('hidden');
              }
              return;
            }
          } else if (cornerLoyaltyActiveMode === 'code') {
            raw = (inp?.value || '').replace(/\D/g, '');
            if (raw.length < 4) {
              if (fb) {
                fb.className = 'mb-2 text-center text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C]';
                fb.textContent = 'Saisissez un code de 4 à 6 chiffres.';
                fb.classList.remove('hidden');
              }
              return;
            }
          } else {
            raw = (inp?.value || '').replace(/\D/g, '');
            if (raw.length < 8) {
              if (fb) {
                fb.className = 'mb-2 text-center text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C]';
                fb.textContent = 'Saisissez 10 chiffres.';
                fb.classList.remove('hidden');
              }
              return;
            }
          }
          subBtn.disabled = true;
          const orig = subBtn.textContent;
          subBtn.textContent = 'Vérification...';
          try {
            const kPhone = document.getElementById('kiosk-loyalty-phone');
            const pPhone = document.getElementById('pay-loyalty-phone');
            if (kPhone) kPhone.value = raw;
            if (pPhone) pPhone.value = raw;
            await kioskCheckLoyalty();
            const pts = (kioskLoyalty && typeof kioskLoyalty.points === 'number') ? kioskLoyalty.points : 0;
            if (fb) {
              fb.className = 'mb-2 text-center text-[11px] font-bold px-2.5 py-1.5 rounded-lg bg-[#F0FDF4] border border-[#BBF7D0] text-[#166534]';
              fb.textContent = 'Compte lié : ' + pts + ' pts disponibles';
              fb.classList.remove('hidden');
            }
            updatePillSummary();
            setTimeout(() => {
              if (panel && pillBtn) {
                panel.classList.add('hidden');
                pillBtn.classList.remove('hidden');
              }
            }, 1400);
          } catch (_e) {} finally {
            subBtn.disabled = false;
            subBtn.textContent = orig;
          }
        });
      }
    })();

    function showSplashScreen() {
      clearAllInactivityTimers();
      document.getElementById('kiosk-app').classList.add('hidden');
      document.getElementById('kiosk-app').classList.remove('flex');
      syncCornerLoyaltyVisibility(true);
      const svc = document.getElementById('service-mode-screen');
      if (window.__PH_KIOSK_SHOW_ATTRACT__ === false) {
        document.getElementById('splash-screen').classList.add('hidden');
        if (svc) { svc.classList.remove('hidden'); svc.classList.add('flex'); }
        return;
      }
      if (svc) { svc.classList.add('hidden'); svc.classList.remove('flex'); }
      document.getElementById('splash-screen').classList.remove('hidden');
    }

    function updatePmrBtnUI() {
      const on = document.body.classList.contains('kiosk-pmr-mode');
      const btn = document.getElementById('btn-pmr-toggle');
      if (btn) {
        btn.className = on
          ? 'w-full py-2.5 px-3 rounded-xl bg-[#111827] border border-[#111827] text-[#FFFFFF] text-[11px] md:text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm'
          : 'w-full py-2.5 px-3 rounded-xl bg-[#FFFFFF] border border-[#E2E8F0] hover:border-[#1A1A1A] text-[#374151] text-[11px] md:text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm';
        btn.innerHTML = `<span class="text-base leading-none">♿</span><span>${on ? 'PMR actif' : 'Accessibilité'}</span>`;
      }
    }

    function togglePmrMode() {
      document.body.classList.toggle('kiosk-pmr-mode');
      updatePmrBtnUI();
      requestAnimationFrame(() => moveCategoryActivePill(activeCategory));
    }

    function selectType(t) {
      orderType = t;
      clearCartInlineError();
      const badge = document.getElementById('badge-type');
      if (badge) badge.innerText = t;
      const isDine = normText(t).includes('place') || normText(t).includes('table');
      const btnDine = document.getElementById('btn-dine');
      const btnTake = document.getElementById('btn-take');
      if (btnDine && btnTake) {
        btnDine.className = `px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition ${isDine ? 'bg-[#FFFFFF] text-[#1A1A1A] shadow-sm' : 'text-[#334155]'}`;
        btnTake.className = `px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition ${!isDine ? 'bg-[#FFFFFF] text-[#1A1A1A] shadow-sm' : 'text-[#334155]'}`;
      }
    }

    function isSkipOvenProduct(p) {
      if (!p) return false;
      const metaSkip = Array.isArray(p.meta_data)
        ? p.meta_data.find(m => m && (m.key === '_pizza_hub_skip_oven' || m.key === '_skip_oven' || m.key === 'skip_oven'))
        : null;
      if (metaSkip) {
        if (metaSkip.value === '1' || metaSkip.value === 1 || metaSkip.value === true || metaSkip.value === 'true') return true;
        if (metaSkip.value === '0' || metaSkip.value === 0 || metaSkip.value === false || metaSkip.value === 'false') return false;
      }
      if (p.skip_oven === false || p.skip_oven === 'false' || p.skip_oven === 0 || p.skip_oven === '0') {
        return false;
      }
      if (p.skip_oven === true || p.skip_oven === 'true' || p.skip_oven === 1 || p.skip_oven === '1') {
        return true;
      }
      const titleLower = normText(p.name);
      return (p.categories || []).some((cat) => {
        const slug = normText(cat.slug);
        const name = normText(cat.name);
        if ((slug.includes('dessert') || name.includes('dessert')) && (titleLower.includes('pizza') || titleLower.includes('cookie') || titleLower.includes('fondant') || titleLower.includes('moelleux') || titleLower.includes('churro'))) {
          return false;
        }
        return slug.includes('boisson') || slug.includes('dessert') || slug.includes('drink') || slug.includes('sauce')
          || name.includes('boisson') || name.includes('dessert') || name.includes('drink') || name.includes('sauce');
      });
    }

    function getProductRole(p) {
      const vt = normText(p?.variation_type || '');
      const title = normText(p?.name);
      if (vt === 'box_chicken' || title.includes('box chicken') || title.includes('box tapas')) return 'side';
      if (['menu', 'menu_smash', 'menu_pizza_solo', 'menu_pizza_duo', 'menu_pizza_famille'].includes(vt)) return 'bundle';
      if (vt === 'pizza') return 'pizza';
      if (vt === 'burger') return 'burger';
      if (vt === 'simple') {
        const slugs0 = (p?.categories || []).map(c => normText(c.slug || c.name));
        if (slugs0.some(s => s.includes('boisson') || s.includes('drink'))) return 'drink';
        if (slugs0.some(s => s.includes('dessert'))) return 'dessert';
        return 'direct_side';
      }

      const metaRole = p?.ph_role || (Array.isArray(p?.meta_data) ? p.meta_data.find(m => m && m.key === '_pizza_hub_role')?.value : '');
      const nr = normText(metaRole);
      if (nr === 'formula' || nr === 'bundle') return 'bundle';
      if (['pizza', 'burger', 'panuozzo', 'bistrot', 'side', 'sundae', 'milkshake', 'dessert', 'drink', 'sauce'].includes(nr)) return nr;

      const slugs = (p?.categories || []).map(c => normText(c.slug));
      const names = (p?.categories || []).map(c => normText(c.name));
      const all = slugs.concat(names).join(' ');
      if (all.includes('menus-box') || all.includes('formule') || title.startsWith('menu ')) return 'bundle';
      if (all.includes('burger') || title.includes('burger') || title.includes('smash')) return 'burger';
      if (all.includes('boisson') || all.includes('drink')) return 'drink';
      if (all.includes('dessert')) return 'dessert';
      if (all.includes('sides-entrees') || all.includes('entree') || all.includes('side') || all.includes('tapas') || title.includes('frites') || title.includes('tenders') || title.includes('sticks') || title.includes('onion')) return 'direct_side';
      if (all.includes('pizza') || title.includes('pizza')) return 'pizza';
      return isSkipOvenProduct(p) ? 'drink' : 'pizza';
    }

    function hasHalalBeefOrMeat(p) {
      const text = normText(`${p.name} ${stripHtml(p.short_description)}`);
      return text.includes('boeuf') || text.includes('merguez') || text.includes('pepperoni') || text.includes('bresaola');
    }

    function inferAllergens(p) {
      if (Array.isArray(p?.allergen_labels) && p.allergen_labels.length > 0) {
        return p.allergen_labels;
      }
      const text = normText(`${p.name} ${stripHtml(p.short_description)} ${stripHtml(p.description)}`);
      const role = getProductRole(p);
      const allergens = [];
      if (role === 'pizza' || text.includes('focaccia') || text.includes('garlic bread') || text.includes('arancini') || text.includes('crouton') || text.includes('tiramisu') || text.includes('fondant')) {
        allergens.push('Gluten');
      }
      if (role === 'pizza' || text.includes('mozzarella') || text.includes('burrata') || text.includes('fromage') || text.includes('creme') || text.includes('chevre') || text.includes('boursin') || text.includes('mascarpone') || (text.includes('panna') && !text.includes('acqua panna')) || text.includes('parmesan') || text.includes('gorgonzola')) {
        allergens.push('Lait');
      }
      if (text.includes('pistache') || text.includes('noix')) allergens.push('Fruits à coque');
      if (text.includes('saumon') || text.includes('thon')) allergens.push('Poisson');
      if (text.includes('oeuf') || text.includes('tiramisu') || text.includes('fondant')) allergens.push('Œuf');
      return allergens;
    }

    function productHasTag(p, tagKey) {
      const target = normText(tagKey);
      return (p.tags || []).some(t => normText(t.slug) === target || normText(t.name) === target);
    }

    function moveCategoryActivePill(slug) {
      const pill = document.getElementById('cat-active-pill');
      const target = document.querySelector(`#category-sidebar-list .cat-pill[data-cat="${slug}"]`);
      if (!pill || !target) return;
      pill.style.height = `${target.offsetHeight}px`;
      pill.style.transform = `translate3d(0, ${target.offsetTop}px, 0)`;
    }

    function setCategoryFilter(slug) {
      activeCategory = slug;
      document.querySelectorAll('#category-sidebar-list .cat-pill').forEach(btn => {
        const active = btn.dataset.cat === slug;
        btn.classList.toggle('is-active', active);
        if (active) {
          btn.classList.remove('text-[#1A1A1A]');
          btn.classList.add('text-[#FFFFFF]');
        } else {
          btn.classList.remove('text-[#FFFFFF]');
          btn.classList.add('text-[#1A1A1A]');
        }
      });
      requestAnimationFrame(() => moveCategoryActivePill(slug));
      const titleEl = document.getElementById('catalog-section-title');
      const subEl = document.getElementById('catalog-section-sub');
      const ctxBadge = document.getElementById('catalog-context-badge');
      if (slug === 'featured' && window.PHMerchandising) {
        const ctx = window.PHMerchandising.getMealContext();
        if (titleEl) titleEl.innerText = ctx.title;
        if (subEl) subEl.innerText = ctx.subtitle + ' • Fait minute';
        if (ctxBadge) { ctxBadge.innerText = ctx.badge; ctxBadge.classList.remove('hidden'); }
      } else {
        if (titleEl) titleEl.innerText = CATEGORY_TITLES[slug] || 'La Carte';
        if (subEl) subEl.innerText = 'Classé par popularité • Touchez un produit pour choisir';
        if (ctxBadge) ctxBadge.classList.add('hidden');
      }
      const mainEl = document.getElementById('catalog-main');
      if (mainEl) mainEl.scrollTo({ top: 0, behavior: 'smooth' });
      renderCatalogUI();
    }

    function hydrateAttractAndSidebarPhotos() {
      if (!Array.isArray(catalog) || !catalog.length) return;
      const catSlugs = ['menus-box', 'pizzas', 'burgers-smash', 'sides-entrees', 'desserts', 'boissons'];
      catSlugs.forEach(slug => {
        const pool = catalog.filter(p => p.images?.length && (p.categories || []).some(c => normText(c.slug) === normText(slug) || (slug === 'sides-entrees' && normText(c.slug) === 'sides-tapas')));
        const sorted = window.PHMerchandising ? window.PHMerchandising.sortProductsByPopularity(pool) : pool;
        const prod = sorted[0];
        const slot = document.querySelector(`[data-cat-thumb="${slug}"]`);
        if (prod && slot) {
          slot.innerHTML = `<img src="${escapeHtml(prod.images[0].src)}" alt="" class="w-full h-full object-cover" loading="lazy">`;
        }
      });
      // Met à jour la vignette "Nos Incontournables" avec le #1 recommandé (jamais une sauce)
      const featuredList = window.PHMerchandising ? window.PHMerchandising.getFeaturedHomeProducts(catalog, 6) : catalog;
      const topProd = featuredList.find(p => p.images?.length) || catalog.find(p => p.images?.length);
      const featSlot = document.querySelector('[data-cat-thumb="featured"]');
      if (topProd && featSlot) {
        featSlot.innerHTML = `<img src="${escapeHtml(topProd.images[0].src)}" alt="" class="w-full h-full object-cover" loading="lazy">`;
      }
      // Met à jour les 4 slides de l'Attract Screen avec les photos HD locales du catalogue
      const slideTargets = ['burgers-smash', 'pizzas', 'menus-box', 'desserts'];
      slideTargets.forEach((slug, idx) => {
        const prod = catalog.find(p => p.images?.length && (p.categories || []).some(c => normText(c.slug) === normText(slug)));
        const slideImg = document.querySelector(`#attract-carousel .attract-slide[data-slide-idx="${idx}"] img`);
        if (prod && slideImg) slideImg.src = prod.images[0].src;
      });
      requestAnimationFrame(() => moveCategoryActivePill(activeCategory));
    }

    function renderBestsellersStrip() {
      const wrap = document.getElementById('kiosk-bestsellers-wrap');
      const rail = document.getElementById('kiosk-bestsellers-rail');
      if (!wrap || !rail) return;
      // Sur "featured", la grille principale EST déjà "Nos Incontournables" (évite la redondance visuelle)
      if (activeCategory !== 'featured' || activeTag) {
        wrap.classList.add('hidden');
        return;
      }
      let picks = window.PHMerchandising
        ? window.PHMerchandising.getFeaturedHomeProducts(catalog, 6).filter(p => p.stock_status !== 'outofstock')
        : catalog.filter(p => p.stock_status !== 'outofstock' && productHasTag(p, 'best-seller')).slice(0, 6);
      if (!picks.length) { wrap.classList.add('hidden'); return; }
      wrap.classList.remove('hidden');
      const popBadges = window.PHMerchandising ? window.PHMerchandising.computePopularityBadges(catalog) : {};
      rail.innerHTML = picks.map((p, idx) => {
        const img = p.images?.length ? p.images[0].src : '';
        const priceVal = (parseFloat(p.price) || 0).toFixed(2).replace('.', ',');
        const role = getProductRole(p);
        const btnLbl = role === 'bundle' ? 'COMPOSER' : (['pizza', 'burger', 'panuozzo', 'bistrot', 'side', 'sundae', 'milkshake'].includes(role) ? '+ CHOISIR' : '+ AJOUTER');
        const badgeText = idx === 0 ? '🏆 N°1 DES VENTES' : (popBadges[String(p.id)] ? ('🔥 ' + popBadges[String(p.id)]) : '★ Recommandé');
        return `
          <button type="button" data-kiosk-act="product-click" data-pid="${p.id}" class="snap-start shrink-0 w-60 sm:w-64 bg-[#FFFFFF] rounded-2xl border border-[#ECECEF] shadow-[0_8px_22px_rgba(0,0,0,0.06)] overflow-hidden text-left flex flex-col cursor-pointer">
            <div class="h-32 w-full relative overflow-hidden bg-[#F7F7F8]">
              ${img ? `<img src="${escapeHtml(img)}" alt="${escapeHtml(p.name)}" class="w-full h-full object-cover">` : ''}
              <span class="absolute top-2 left-2 bg-[#F59E0B] text-[#111111] text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full shadow">${badgeText}</span>
            </div>
            <div class="p-3.5 flex-1 flex flex-col justify-between gap-2">
              <div class="font-display text-sm font-extrabold text-[#1A1A1A] leading-snug line-clamp-2">${escapeHtml(p.name)}</div>
              <div class="flex items-center justify-between gap-2 pt-1">
                <span class="font-display text-lg font-black text-[#1A1A1A]">${priceVal} €</span>
                <span data-card-btn class="px-3 py-1.5 rounded-xl bg-[#D62828] text-[#FFFFFF] text-[11px] font-black">${btnLbl}</span>
              </div>
            </div>
          </button>
        `;
      }).join('');
    }

    function toggleTagFilter(tagKey) {
      activeTag = (activeTag === tagKey) ? null : tagKey;
      document.querySelectorAll('#tag-filters .tag-pill').forEach(btn => {
        const active = btn.dataset.tag === activeTag;
        btn.className = active
          ? 'tag-pill shrink-0 px-4 py-2 rounded-full bg-[#D62828] text-[#FFFFFF] text-xs font-extrabold shadow-sm'
          : 'tag-pill shrink-0 px-4 py-2 rounded-full bg-[#FFFFFF] border border-[#E5E7EB] text-[#374151] text-xs font-extrabold';
      });
      renderCatalogUI();
    }

    function kioskFlyToCart(sourceEl, imgSrc) {
      const target = document.getElementById('cart-fab-btn') || document.getElementById('cart-count-badge');
      if (window.PHMotion && typeof window.PHMotion.flyToCart === 'function') {
        window.PHMotion.flyToCart(sourceEl, target, imgSrc);
        return;
      }
      triggerCartPulse();
    }

    function flashKioskCardBtn(cardEl) {
      if (!cardEl) return;
      const btn = cardEl.querySelector('[data-card-btn]') || (cardEl.matches && cardEl.matches('[data-card-btn]') ? cardEl : null);
      if (!btn) return;
      const prev = btn.dataset.origLabel || btn.innerText;
      btn.dataset.origLabel = prev;
      btn.innerText = '✓ AJOUTÉ';
      btn.classList.add('!bg-[#16A34A]', 'scale-95');
      setTimeout(() => {
        btn.innerText = prev;
        btn.classList.remove('!bg-[#16A34A]', 'scale-95');
      }, 650);
    }

    function addDirectToCart(product, triggerEl = null) {
      if (product?.stock_status === 'outofstock') return;
      const role = getProductRole(product);
      const skip = isSkipOvenProduct(product);
      const unitPrice = parseFloat(product.price) || 0;
      const rowId = `direct-${product.id}`;
      const existing = cart.find(x => x.rowId === rowId && !x.bundleGroupId);
      if (existing) existing.qty += 1;
      else {
        cart.push({
          rowId, productId: product.id, name: product.name,
          size: '', crust: '', base: '', removals: [], extras: [], toppings: [], note: '', includedSauce: '',
          menuTier: '', menuSide: '', menuDrink: '', cooking: '', flavor: '', chantilly: '',
          skip_oven: skip, categoryType: role, baseUnitPrice: unitPrice, price: unitPrice, qty: 1
        });
      }
      const img = product.images?.length ? product.images[0].src : '';
      if (triggerEl) {
        flashKioskCardBtn(triggerEl);
        kioskFlyToCart(triggerEl, img);
      } else {
        triggerCartPulse();
      }
      renderCart();
      showToast(`${product.name} ajouté au panier`, img);
    }

    function handleProductClick(id, triggerEl = null) {
      const prod = catalog.find(p => p.id === id);
      if (!prod || prod.stock_status === 'outofstock') return;
      const role = getProductRole(prod);
      if (role === 'bundle') { openFormulaWizard(prod); return; }
      if (['pizza', 'burger', 'panuozzo', 'bistrot', 'side', 'sundae', 'milkshake'].includes(role)) {
        openKioskWiz(prod, triggerEl);
        return;
      }
      addDirectToCart(prod, triggerEl);
    }

    async function loadCatalog() {
      const box = document.getElementById('catalog-container');
      if (box && catalog.length === 0 && window.PHMotion) {
        window.PHMotion.renderSkeletonGrid(box, 8, 'card');
      }
      const KIOSK_PARAMS = new URLSearchParams(window.location.search);
      const KIOSK_CUSTOM_CATS = (KIOSK_PARAMS.get('cats') || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
      const KIOSK_CUSTOM_NAME = (KIOSK_PARAMS.get('kiosk_name') || '').trim();
      const KIOSK_DEFAULT_MODE = (KIOSK_PARAMS.get('mode') || '').trim().toLowerCase();
      if (KIOSK_CUSTOM_NAME) {
        window.PH_KIOSK_NAME = KIOSK_CUSTOM_NAME;
        document.title = KIOSK_CUSTOM_NAME + ' — Borne Tactile';
        if (!document.getElementById('ph-kiosk-name-pill')) {
          const pill = document.createElement('span');
          pill.id = 'ph-kiosk-name-pill';
          pill.textContent = KIOSK_CUSTOM_NAME;
          const headerLeft = document.querySelector('#kiosk-app > header > div:first-child');
          if (headerLeft) {
            pill.style.cssText = 'display:inline-flex;align-items:center;padding:2px 7px;border-radius:6px;background:rgba(20,20,22,0.08);color:#52525B;font-size:10px;font-weight:700;letter-spacing:0.01em;white-space:nowrap;line-height:1.2;';
            headerLeft.prepend(pill);
          } else {
            pill.style.cssText = 'position:fixed;top:4px;left:6px;z-index:40;padding:2px 6px;border-radius:5px;background:rgba(20,20,22,0.72);color:#FFFFFF;font-size:9.5px;font-weight:700;line-height:1.1;pointer-events:none;';
            document.body.appendChild(pill);
          }
        }
      }
      if (KIOSK_DEFAULT_MODE === 'dine_in' || KIOSK_DEFAULT_MODE === 'takeaway') {
        try { orderMode = KIOSK_DEFAULT_MODE === 'dine_in' ? 'Sur Place' : 'À Emporter'; } catch (_e) {}
      }

      try {
        const res = await fetch('/api/products');
        const data = await res.json();
        if (Array.isArray(data)) {
          let mapped = data.map(p => ({
            ...p,
            name: decodeHtmlEntities(p.name),
            short_description: decodeHtmlEntities(p.short_description),
            description: decodeHtmlEntities(p.description),
            categories: Array.isArray(p.categories)
              ? p.categories.map(c => ({ ...c, name: decodeHtmlEntities(c.name) }))
              : []
          }));
          if (KIOSK_CUSTOM_CATS.length > 0) {
            mapped = mapped.filter(p => (p.categories || []).some(c => KIOSK_CUSTOM_CATS.includes(String(c.slug || '').toLowerCase())));
          }
          catalog = mapped;
        }
      } catch(e) {}
      hydrateAttractAndSidebarPhotos();
      setCategoryFilter(activeCategory || 'featured');
    }

    function getFilteredCatalog() {
      let base;
      if (activeCategory === 'featured') {
        base = window.PHMerchandising
          ? window.PHMerchandising.getFeaturedHomeProducts(catalog, 16)
          : catalog.filter(p => !(p.categories || []).some(c => normText(c.slug) === 'sauces'));
      } else {
        base = catalog.filter(p => (p.categories || []).some(c => {
          const cs = normText(c.slug);
          const ac = normText(activeCategory);
          if (ac === 'sides-entrees') return cs === 'sides-entrees' || cs === 'sides-tapas';
          return cs === ac;
        }));
        if (window.PHMerchandising) {
          base = window.PHMerchandising.sortProductsByPopularity(base);
        }
      }
      return base.filter(p => {
        if (activeTag === 'ready-now') {
          if (!isSkipOvenProduct(p)) return false;
        } else if (activeTag && !productHasTag(p, activeTag)) {
          return false;
        }
        return true;
      });
    }

    function getBundleCardSavings(p) {
      if (p && Number(p.savings_amount) > 0) return Number(p.savings_amount);
      if (getProductRole(p) !== 'bundle' && !(p && normText(p.name).includes('box'))) return 0;
      const n = normText(p?.name);
      if (n.includes('famille')) return 4.50;
      if (n.includes('duo')) return 3.90;
      if (n.includes('smash') || n.includes('solo')) return 3.50;
      if (n.includes('box')) return 3.00;
      return 2.50;
    }

    function renderCatalogUI() {
      renderBestsellersStrip();
      const box = document.getElementById('catalog-container');
      const countLabel = document.getElementById('catalog-count-label');
      box.innerHTML = '';
      const filtered = getFilteredCatalog();
      if (countLabel) countLabel.innerText = `${filtered.length} articles`;

      if (filtered.length === 0) {
        box.innerHTML = '<div class="col-span-full text-center py-14 bg-[#FFFFFF] rounded-2xl shadow-[0_8px_24px_rgba(0,0,0,0.06)]"><p class="font-display text-xl font-bold text-[#334155]">Aucun produit dans cette sélection</p></div>';
        return;
      }

      const popBadges = window.PHMerchandising ? window.PHMerchandising.computePopularityBadges(catalog) : {};
      filtered.forEach((p) => {
        const isOut = p.stock_status === 'outofstock';
        const img = p.images?.length ? p.images[0].src : 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=800';
        const priceVal = (parseFloat(p.price) || 0).toFixed(2).replace('.', ',');
        const role = getProductRole(p);
        const bundleSavings = getBundleCardSavings(p);
        const autoBadge = popBadges[String(p.id)] || '';

        const badgesHtml = [];
        if (autoBadge === 'N°1 DES VENTES') {
          badgesHtml.push('<span class="ph-prod-badge-primary px-2.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide shadow-sm">N°1 des ventes</span>');
        } else if (autoBadge === 'POPULAIRE') {
          badgesHtml.push('<span class="ph-prod-badge-primary px-2.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide shadow-sm">Populaire</span>');
        }
        if (bundleSavings > 0) {
          const savLbl = p.savings_label ? escapeHtml(p.savings_label) : `Économisez ${bundleSavings.toFixed(2).replace('.', ',')} €`;
          badgesHtml.push(`<span class="ph-prod-badge px-2.5 py-0.5 rounded-md text-[11px] font-bold">${savLbl}</span>`);
        }
        if (!autoBadge && productHasTag(p, 'best-seller')) {
          badgesHtml.push('<span class="ph-prod-badge-primary px-2.5 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wide">Best-Seller</span>');
        }
        if (productHasTag(p, 'epice')) {
          badgesHtml.push('<span class="ph-prod-badge px-2.5 py-0.5 rounded-md text-[11px] font-bold">Épicé</span>');
        }
        if (productHasTag(p, 'vegetarien')) {
          badgesHtml.push('<span class="ph-prod-badge px-2.5 py-0.5 rounded-md text-[11px] font-bold">Végétarien</span>');
        } else if (hasHalalBeefOrMeat(p)) {
          badgesHtml.push('<span class="ph-prod-badge px-2.5 py-0.5 rounded-md text-[11px] font-bold">100 % Bœuf</span>');
        }

        const allergens = inferAllergens(p);
        const shortDesc = stripHtml(p.short_description);

        const card = document.createElement('div');
        card.dataset.productId = String(p.id);
        card.dataset.out = isOut ? '1' : '0';
        card.onclick = () => { if (!isOut) handleProductClick(p.id, card); };
        card.className = `ph-pressable bg-[#FFFFFF] rounded-2xl border border-[#ECECEF] flex flex-col justify-between overflow-hidden shadow-[0_8px_24px_rgba(0,0,0,0.05)] ${isOut ? 'opacity-60 grayscale cursor-not-allowed' : 'hover:-translate-y-1 hover:shadow-[0_14px_32px_rgba(0,0,0,0.09)] cursor-pointer'}`;

        const isConfigurable = ['pizza', 'burger', 'panuozzo', 'bistrot', 'side', 'sundae', 'milkshake'].includes(role);
        const ctaLabel = isOut ? 'Épuisé' : (role === 'bundle' ? '+ COMPOSER' : (isConfigurable ? '+ CHOISIR' : '+ AJOUTER'));

        card.innerHTML = `
          <div>
            <div class="aspect-[4/3] w-full relative overflow-hidden bg-[#F7F7F8]">
              <img src="${escapeHtml(safeImgUrl(img))}" alt="${escapeHtml(p.name)}" loading="lazy" class="w-full h-full object-cover">
              ${badgesHtml.length ? `<div class="absolute top-2.5 left-2.5 flex flex-wrap gap-1">${badgesHtml.slice(0, 2).join('')}</div>` : ''}
              ${isOut ? '<div class="absolute inset-0 bg-black/55 flex items-center justify-center p-2"><span class="bg-[#1A1A1A] text-[#FFFFFF] font-display text-sm font-bold px-3.5 py-1.5 rounded-full text-center">Victime de son succès</span></div>' : ''}
            </div>
            <div class="p-4 pb-2">
              <h3 class="font-display text-lg font-extrabold text-[#1A1A1A] leading-snug">${escapeHtml(p.name)}</h3>
              ${shortDesc ? `<p class="text-xs text-[#334155] mt-1 line-clamp-2 leading-relaxed">${escapeHtml(shortDesc)}</p>` : ''}
              ${allergens.length ? `<div class="ph-allergen-pill mt-2 inline-flex items-center gap-1 bg-[#F8FAFC] border border-[#E2E8F0] text-[#475569] rounded-md px-2 py-0.5 text-[10px] font-semibold max-w-full truncate"><span class="truncate">${escapeHtml(allergens.slice(0, 3).join(', '))}${allergens.length > 3 ? '…' : ''}</span></div>` : ''}
            </div>
          </div>
          <div class="px-4 pb-4 pt-2 flex items-center justify-between gap-2">
            <span class="font-display text-2xl font-black text-[#1A1A1A]">${priceVal} €</span>
            <span data-card-btn class="px-4 py-2.5 rounded-xl font-display font-black text-xs sm:text-sm tracking-wide transition ${isOut ? 'bg-[#F3F4F6] text-[#9CA3AF]' : 'bg-[#D62828] text-[#FFFFFF]'}">
              ${ctaLabel}
            </span>
          </div>
        `;
        box.appendChild(card);
      });
      if (typeof window.onKioskCatalogRendered === 'function') {
        window.onKioskCatalogRendered(filtered);
      }
    }

    // =========================================================================
    // WIZARD UNIFIÉ BORNE (FAÇON MCDO / BURGER KING / BISTROT) — #modal-unified-wizard
    // =========================================================================
    const KWIZ_MENU_TIERS = [
      { id: 'seul', label: 'Burger Seul', sub: 'À la carte uniquement', delta: 0, badge: '' },
      { id: 'normal', label: 'En Menu (+Frites & Boisson)', sub: '+ Accompagnement Frites + Boisson 33cl', delta: 3.50, badge: 'Meilleur choix' }
    ];
    const KWIZ_MENU_SIDES = [
      { id: 'frites', name: 'Frites Maison', extra: 0 },
      { id: 'cheddar', name: 'Frites Cheddar Fondu', extra: 1.50 }
    ];
    const KWIZ_INCLUDED_SAUCES = ['Ketchup', 'Mayo', 'Algérienne', 'Biggy', 'Samouraï', 'Barbecue'];
    const KWIZ_BURGER_SAUCES = ['Ketchup', 'Mayo', 'Algérienne', 'Biggy', 'Samouraï'];
    const KWIZ_BURGER_REMOVALS = ['Sans oignons', 'Sans cornichons', 'Sans tomates', 'Sans salade', 'Sans sauce', 'Sans fromage'];
    const KWIZ_BURGER_EXTRAS = [
      { name: 'Double Steak', price: 2.50 },
      { name: 'Cheddar fondu', price: 1.00 },
      { name: 'Oignons caramélisés', price: 0.90 }
    ];
    const KWIZ_BISTROT_SAUCES = ['Huile d\'Olive & Balsamique', 'Sauce César Maison', 'Crème de Truffe', 'Sauce Pesto Basilic', 'Sans sauce / À part'];
    const KWIZ_BISTROT_REMOVALS = ['Sans oignons', 'Sans parmesan', 'Sans croûtons', 'Sans tomates', 'Sans roquette'];
    const KWIZ_BISTROT_EXTRAS = [
      { name: 'Burrata Entière', price: 3.50 },
      { name: 'Poulet Croustillant', price: 2.50 },
      { name: 'Œuf Parfait', price: 1.50 },
      { name: 'Copeaux de Parmesan', price: 1.20 }
    ];
    const KWIZ_SUNDAE_TOPPINGS = ['Caramel Beurre Salé', 'Chocolat Fondant', 'Coulis Fraise', 'Nutella & Noisettes', 'Speculoos'];

    let kwiz = null;

    function kwizHasBeef(prod) {
      const txt = normText(`${prod?.name} ${stripHtml(prod?.short_description)}`);
      return txt.includes('boeuf') || txt.includes('smash') || txt.includes('steak') || txt.includes('montagnard');
    }

    function kwizIncludedSauceLimit(prod, role) {
      const txt = normText(prod?.name);
      if (role === 'side' && txt.includes('box')) return 3;
      return 2;
    }

    function kwizMenuEligible(role) {
      return role === 'burger';
    }

    let kwizAutoAdvanceTimer = null;

    function clearKwizAutoAdvance() {
      if (kwizAutoAdvanceTimer) {
        clearTimeout(kwizAutoAdvanceTimer);
        kwizAutoAdvanceTimer = null;
      }
    }

    function kwizScheduleAutoAdvance(expectedStep) {
      clearKwizAutoAdvance();
      kwizAutoAdvanceTimer = setTimeout(() => {
        kwizAutoAdvanceTimer = null;
        if (!kwiz || kwiz.step !== expectedStep) return;
        const steps = kwizGetSteps();
        if (kwiz.step < steps.length - 1) {
          kwiz.dir = 'next';
          kwiz.step += 1;
          kwizClearError();
          renderKioskWiz();
          const sc = document.getElementById('kwiz-scroll');
          if (sc) sc.scrollTop = 0;
        }
      }, 250);
    }

    function kwizGetSteps() {
      if (!kwiz) return [{ key: 'customize', label: 'Personnaliser' }];
      if (kwizMenuEligible(kwiz.role) && !kwiz.lockSingleDish) {
        if (kwiz.menuTier === 'seul') {
          return [
            { key: 'mode', label: '1. Format' },
            { key: 'customize', label: '2. Personnaliser' }
          ];
        }
        return [
          { key: 'mode', label: '1. Format' },
          { key: 'customize', label: '2. Le Burger' },
          { key: 'side', label: '3. Accompagnement' },
          { key: 'drink', label: '4. Boisson 33cl' }
        ];
      }
      return [{ key: 'customize', label: 'Personnalisation' }];
    }

    function getKwizMenuSideImage(sd) {
      const m = catalog.find(p => p.images?.length && normText(p.name).includes(normText(sd.id === 'mozza' ? 'mozzarella' : (sd.id === 'cheddar' ? 'cheddar' : (sd.id === 'salade' ? 'salade' : sd.name.split(' ')[0])))));
      if (m) return m.images[0].src;
      const anySide = catalog.find(p => p.images?.length && getProductRole(p) === 'side');
      return anySide ? anySide.images[0].src : '';
    }

    function openKioskWiz(prod, triggerEl = null, opts = null) {
      if (!prod || prod.stock_status === 'outofstock') return;
      clearKwizAutoAdvance();
      const role = getProductRole(prod);
      const isWhitePizza = normText(`${prod.name} ${stripHtml(prod.short_description)}`).includes('creme') || normText(prod.name).includes('truffe') || normText(prod.name).includes('chev') || normText(prod.name).includes('4 fromages');
      const init = opts?.initialConfig || {};
      const lockSingleDish = Boolean(opts?.callback);
      const eligible = kwizMenuEligible(role) && !lockSingleDish;

      const defMenuDrink = (Array.isArray(catalog) ? catalog.find(p => p.stock_status !== 'outofstock' && (p.categories || []).some(c => /boisson|drink/i.test(String(c.slug || c.name || '')))) : null) || null;
      const defIncSauces = role === 'side'
        ? ['Algérienne', 'Biggy', 'Barbecue'].slice(0, kwizIncludedSauceLimit(prod, role))
        : [];
      const menuGridEl = document.getElementById('menu-scroll') || document.querySelector('main');
      window._kioskSavedScroll = menuGridEl ? menuGridEl.scrollTop : (window.scrollY || 0);

      kwiz = {
        prod,
        role,
        triggerEl,
        callback: typeof opts?.callback === 'function' ? opts.callback : null,
        lockSingleDish,
        step: 0,
        dir: 'next',
        menuTier: 'seul',
        // Dish options (tous les groupes obligatoires pré-sélectionnés par défaut)
        size: PIZZA_FORMATS.find(f => f.name === init.size) || PIZZA_FORMATS[0],
        crust: PIZZA_CRUSTS.find(c => c.name === init.crust) || PIZZA_CRUSTS[0],
        base: PIZZA_BASES.find(b => b.name === init.base) || (isWhitePizza ? PIZZA_BASES[1] : PIZZA_BASES[0]),
        cooking: init.cooking || (kwizHasBeef(prod) && (role === 'burger' || role === 'panuozzo') ? 'À point' : ''),
        dishSauce: init.includedSauce || '',
        burgerSauces: [],
        removals: Array.isArray(init.removals) ? [...init.removals] : [],
        extraCounts: {},
        note: init.note || '',
        // Menu options
        menuSide: eligible ? KWIZ_MENU_SIDES[0] : null,
        menuDrink: eligible ? defMenuDrink : null,
        includedSauces: defIncSauces,
        extraSauceCounts: {},
        // Dessert custom
        flavor: role === 'sundae' ? KWIZ_SUNDAE_TOPPINGS[0] : MILKSHAKE_FLAVORS[0],
        chantilly: 'Avec Chantilly'
      };

      const imgEl = document.getElementById('kwiz-img');
      const imgUrl = prod.images?.length ? prod.images[0].src : '';
      if (imgEl) {
        if (imgUrl) { imgEl.src = imgUrl; imgEl.classList.remove('hidden'); }
        else imgEl.classList.add('hidden');
      }
      document.getElementById('kwiz-title').innerText = prod.name;
      document.getElementById('kwiz-sub').innerText = stripHtml(prod.short_description) || 'Composez selon vos envies';
      kwizClearError();
      renderKioskWiz();
      const modal = document.getElementById('modal-unified-wizard');
      modal.classList.remove('hidden');
      modal.classList.add('flex');
    }

    function closeKioskWiz() {
      clearKwizAutoAdvance();
      kwiz = null;
      const modal = document.getElementById('modal-unified-wizard');
      if (modal) {
        modal.classList.add('hidden');
        modal.classList.remove('flex');
      }
      const menuGridEl = document.getElementById('menu-scroll') || document.querySelector('main');
      if (typeof window._kioskSavedScroll === 'number') {
        requestAnimationFrame(() => {
          if (menuGridEl && menuGridEl.scrollHeight > menuGridEl.clientHeight) menuGridEl.scrollTop = window._kioskSavedScroll;
          else window.scrollTo(0, window._kioskSavedScroll);
        });
      }
    }

    function kwizShowError(msg) {
      const box = document.getElementById('kwiz-error');
      const scroll = document.getElementById('kwiz-scroll');
      if (!box) return;
      box.innerText = msg;
      box.classList.remove('hidden', 'error-shake');
      void box.offsetWidth;
      box.classList.add('error-shake');
      if (scroll) scroll.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function kwizClearError() {
      const box = document.getElementById('kwiz-error');
      if (box) box.classList.add('hidden');
    }

    function kwizComputeTotal() {
      if (!kwiz) return { optionExtra: 0, total: 0 };
      const baseProd = parseFloat(kwiz.prod?.price || 0) || 0;
      let optionExtra = 0;

      if (kwiz.role === 'pizza') {
        optionExtra += (kwiz.size?.extra || 0) + (kwiz.crust?.extra || 0) + (kwiz.base?.extra || 0);
      }
      Object.values(kwiz.extraCounts).forEach(entry => {
        if (entry && entry.qty > 0) optionExtra += entry.qty * (parseFloat(entry.price) || 0);
      });
      Object.values(kwiz.extraSauceCounts).forEach(entry => {
        if (entry && entry.qty > 0) optionExtra += entry.qty * (parseFloat(entry.price) || 0);
      });

      let menuDelta = 0;
      if (kwizMenuEligible(kwiz.role) && kwiz.menuTier && kwiz.menuTier !== 'seul') {
        const tier = KWIZ_MENU_TIERS.find(t => t.id === kwiz.menuTier);
        menuDelta += tier ? tier.delta : 0;
        menuDelta += (kwiz.menuSide?.extra || 0);
        if (kwiz.menuDrink) {
          const dn = normText(kwiz.menuDrink.name);
          if (dn.includes('red bull') || dn.includes('50cl')) menuDelta += 0.50;
          else if (/1[.,]25\s*l|\b1\s*l\b/i.test(dn)) menuDelta += 1.50;
        }
      }

      const totalOptionExtra = Math.round((optionExtra + menuDelta) * 100) / 100;
      const total = kwiz.callback
        ? totalOptionExtra
        : Math.round((baseProd + totalOptionExtra) * 100) / 100;
      return { optionExtra: totalOptionExtra, total };
    }

    function kwizPickTierAuto(tierId) {
      if (!kwiz) return;
      kwiz.menuTier = tierId;
      kwiz.dir = 'stay';
      kwizClearError();
      renderKioskWiz();
      kwizScheduleAutoAdvance(kwiz.step);
    }

    function kwizPickSideAuto(idx) {
      if (!kwiz) return;
      kwiz.menuSide = KWIZ_MENU_SIDES[idx];
      kwiz.dir = 'stay';
      kwizClearError();
      renderKioskWiz();
      kwizScheduleAutoAdvance(kwiz.step);
    }

    function kwizPickDrinkAuto(drinkId) {
      if (!kwiz) return;
      kwiz.menuDrink = catalog.find(x => x.id === drinkId) || null;
      kwiz.dir = 'stay';
      kwizClearError();
      renderKioskWiz();
      kwizScheduleAutoAdvance(kwiz.step);
    }

    function kwizIncExtra(name, price, delta) {
      if (!kwiz) return;
      const cur = kwiz.extraCounts[name]?.qty || 0;
      const next = Math.max(0, Math.min(5, cur + delta));
      if (next === 0) delete kwiz.extraCounts[name];
      else kwiz.extraCounts[name] = { qty: next, price: parseFloat(price) || 0 };
      kwiz.dir = 'stay';
      renderKioskWiz();
    }

    function kwizIncExtraSauce(name, delta) {
      if (!kwiz) return;
      const cur = kwiz.extraSauceCounts[name]?.qty || 0;
      const next = Math.max(0, Math.min(5, cur + delta));
      if (next === 0) delete kwiz.extraSauceCounts[name];
      else kwiz.extraSauceCounts[name] = { qty: next, price: 0.50 };
      kwiz.dir = 'stay';
      renderKioskWiz();
    }

    function kwizToggleBurgerSauce(sauce) {
      if (!kwiz) return;
      if (!Array.isArray(kwiz.burgerSauces)) kwiz.burgerSauces = [];
      const i = kwiz.burgerSauces.indexOf(sauce);
      if (i >= 0) kwiz.burgerSauces.splice(i, 1);
      else {
        if (kwiz.burgerSauces.length >= 2) kwiz.burgerSauces.shift();
        kwiz.burgerSauces.push(sauce);
      }
      kwiz.dishSauce = kwiz.burgerSauces.join(', ');
      kwiz.dir = 'stay';
      renderKioskWiz();
    }

    function kwizToggleRemoval(label) {
      if (!kwiz) return;
      const i = kwiz.removals.indexOf(label);
      if (i >= 0) kwiz.removals.splice(i, 1);
      else kwiz.removals.push(label);
      kwiz.dir = 'stay';
      renderKioskWiz();
    }

    function kwizToggleIncludedSauce(sauce) {
      if (!kwiz) return;
      const maxLim = kwizIncludedSauceLimit(kwiz.prod, kwiz.role);
      const i = kwiz.includedSauces.indexOf(sauce);
      if (i >= 0) {
        kwiz.includedSauces.splice(i, 1);
      } else {
        if (kwiz.includedSauces.length >= maxLim) kwiz.includedSauces.shift();
        kwiz.includedSauces.push(sauce);
      }
      kwizClearError();
      kwiz.dir = 'stay';
      renderKioskWiz();
    }

    function kwizRenderExtrasCounterList(items) {
      return `
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          ${items.map(item => {
            const qty = kwiz.extraCounts[item.name]?.qty || 0;
            const escName = item.name.replace(/'/g, "\\'");
            return `
              <div class="flex items-center justify-between gap-2 p-3 rounded-2xl border-2 ${qty > 0 ? 'bg-[#FEF2F2] border-[#D62828]' : 'bg-[#F8FAFC] border-[#E2E8F0]'}">
                <div class="min-w-0">
                  <div class="text-xs sm:text-sm font-extrabold text-[#1A1A1A] truncate">${escapeHtml(item.name)}</div>
                  <div class="text-[11px] font-bold text-[#D62828]">+${item.price.toFixed(2).replace('.', ',')} €</div>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <button type="button" data-kiosk-act="kwiz-inc-extra" data-name="${escapeHtml(item.name)}" data-price="${item.price}" data-delta="-1" class="w-9 h-9 rounded-xl bg-[#FFFFFF] border border-[#CBD5E1] font-extrabold text-base text-[#1A1A1A]">-</button>
                  <span class="w-5 text-center text-sm font-black ${qty > 0 ? 'text-[#D62828]' : 'text-[#334155]'}">${qty}</span>
                  <button type="button" data-kiosk-act="kwiz-inc-extra" data-name="${escapeHtml(item.name)}" data-price="${item.price}" data-delta="1" class="w-9 h-9 rounded-xl bg-[#1A1A1A] text-[#FFFFFF] font-extrabold text-base">+</button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    function renderKioskWiz() {
      if (!kwiz) return;
      const steps = kwizGetSteps();
      const curStep = steps[kwiz.step] || steps[0];
      const progWrap = document.getElementById('kwiz-prog');
      const stepsRow = document.getElementById('kwiz-steps');
      const bar = document.getElementById('kwiz-bar');
      const prevBtn = document.getElementById('kwiz-prev');
      const topBack = document.getElementById('kwiz-top-back');
      const nextBtn = document.getElementById('kwiz-next');
      const nextLbl = document.getElementById('kwiz-next-lbl');
      const priceEl = document.getElementById('kwiz-price');
      const body = document.getElementById('kwiz-body');

      if (steps.length > 1) {
        progWrap.classList.remove('hidden');
        stepsRow.innerHTML = steps.map((st, idx) => `
          <div class="flex-1 text-center py-1.5 px-1.5 rounded-xl truncate ${idx === kwiz.step ? 'bg-[#D62828] text-[#FFFFFF] shadow-sm' : (idx < kwiz.step ? 'bg-[#DCFCE7] text-[#166534]' : 'bg-[#FFFFFF] text-[#334155] border border-[#E2E8F0]')}">${idx < kwiz.step ? '✓ ' : ''}${escapeHtml(st.label)}</div>
        `).join('');
        bar.style.width = `${Math.round(((kwiz.step + 1) / steps.length) * 100)}%`;
      } else {
        progWrap.classList.add('hidden');
      }

      if (prevBtn) prevBtn.classList.toggle('hidden', kwiz.step === 0);
      if (topBack) topBack.classList.toggle('hidden', kwiz.step === 0);

      const isLast = kwiz.step >= steps.length - 1;
      const { optionExtra, total } = kwizComputeTotal();

      if (isLast) {
        nextLbl.innerText = kwiz.callback ? 'VALIDER CE PLAT' : 'AJOUTER AU PANIER';
      } else {
        nextLbl.innerText = `ÉTAPE SUIVANTE ➔`;
      }
      if (kwiz.callback) {
        priceEl.innerText = optionExtra > 0 ? `+${fmtEurKiosk(optionExtra)}` : 'Inclus';
      } else if (window.PHMotion) {
        window.PHMotion.animatePrice(priceEl, total, fmtEurKiosk);
      } else {
        priceEl.innerText = fmtEurKiosk(total);
      }

      const sc = document.getElementById('kwiz-scroll');
      const prevScroll = sc ? sc.scrollTop : 0;
      const stepChanged = (kwiz._lastRenderedStep !== kwiz.step);
      const animCls = (stepChanged && kwiz.dir === 'prev')
        ? 'space-y-5 kwiz-anim-prev'
        : ((stepChanged && kwiz.dir === 'next') ? 'space-y-5 kwiz-anim-next' : 'space-y-5 kwiz-same-step');
      kwiz._lastRenderedStep = kwiz.step;
      kwiz.dir = '';
      body.className = animCls;

      let html = '';
      const baseProd = parseFloat(kwiz.prod?.price || 0) || 0;
      const kwAllergens = inferAllergens(kwiz.prod);

      if (curStep.key === 'mode') {
        // ÉTAPE 1 : FORMAT BURGER (SEUL OU EN MENU)
        if (kwAllergens.length > 0) {
          html += `<div class="flex flex-wrap items-center gap-1.5 bg-[#FFF7ED] border border-[#FDBA74] rounded-2xl px-3.5 py-2.5"><span class="text-[11px] font-extrabold text-[#9A3412] uppercase">⚠️ Allergènes (UE) :</span>${kwAllergens.map(a => `<span class="bg-[#FFFFFF] text-[#9A3412] border border-[#FDBA74] px-2.5 py-0.5 rounded-full text-[11px] font-bold">${escapeHtml(a)}</span>`).join('')}</div>`;
        }
        const orderedTiers = [KWIZ_MENU_TIERS[0], KWIZ_MENU_TIERS[1]];
        html += `
          <div class="text-center mb-2">
            <h4 class="font-display text-2xl sm:text-3xl font-black text-[#1A1A1A]">Format Burger <span class="px-2 py-0.5 rounded-full text-xs font-black bg-[#FEE2E2] text-[#B91C1C]">Obligatoire</span></h4>
            <p class="text-xs sm:text-sm text-[#334155] font-semibold mt-1">Touchez votre format — passage automatique à l'étape suivante</p>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            ${orderedTiers.filter(Boolean).map(t => {
              const active = kwiz.menuTier === t.id;
              const finalP = baseProd + t.delta;
              const icon = t.id === 'seul' ? '🍔' : '🍟';
              return `
                <button type="button" data-kiosk-act="kwiz-pick-tier" data-val="${escapeHtml(t.id)}" class="relative p-5 sm:p-6 rounded-3xl border-3 text-left flex flex-col justify-between min-h-[185px] cursor-pointer ${active ? 'bg-[#F0FDF4] border-[#16A34A] ring-4 ring-[#16A34A]/20' : 'bg-[#FFFFFF] border-[#E2E8F0] hover:border-[#D62828] shadow-[0_10px_24px_rgba(0,0,0,0.06)]'}">
                  ${active ? `<span class="ph-check-pop absolute top-3.5 right-3.5 w-9 h-9 rounded-full bg-[#16A34A] text-[#FFFFFF] flex items-center justify-center font-black text-lg shadow-md">✓</span>` : ''}
                  <div>
                    <div class="flex items-center gap-2 mb-3">
                      <span class="w-11 h-11 rounded-2xl bg-[#F7F7F8] flex items-center justify-center text-2xl">${icon}</span>
                      ${t.badge ? `<span class="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-[#F59E0B] text-[#111111]">${t.badge}</span>` : ''}
                    </div>
                    <div class="font-display text-xl font-black text-[#1A1A1A] leading-tight">${t.label}</div>
                    <div class="text-xs text-[#334155] font-semibold mt-1.5 leading-snug">${t.sub}</div>
                  </div>
                  <div class="mt-4 pt-3 border-t border-[#ECECEF] flex items-baseline justify-between">
                    <span class="text-xs font-extrabold ${t.delta > 0 ? 'text-[#D62828]' : 'text-[#334155]'}">${t.delta > 0 ? `+${fmtEurKiosk(t.delta)}` : 'Inclus'}</span>
                    <span class="font-display text-xl font-black text-[#1A1A1A]">${fmtEurKiosk(finalP)}</span>
                  </div>
                </button>
              `;
            }).join('')}
          </div>
        `;
      } else if (curStep.key === 'customize') {
        if (kwAllergens.length > 0) {
          html += `<div class="flex flex-wrap items-center gap-1.5 bg-[#FFF7ED] border border-[#FDBA74] rounded-2xl px-3.5 py-2"><span class="text-[11px] font-extrabold text-[#9A3412] uppercase">⚠️ Allergènes (UE) :</span>${kwAllergens.map(a => `<span class="bg-[#FFFFFF] text-[#9A3412] border border-[#FDBA74] px-2 py-0.5 rounded-full text-[11px] font-bold">${escapeHtml(a)}</span>`).join('')}</div>`;
        }
        if (kwiz.role === 'pizza') {
          const sizeIcons = ['S', 'M', 'XL'];
          html += `
            <div>
              <div class="text-xs font-extrabold uppercase tracking-wider text-[#334155] mb-2 flex items-center gap-2">Taille de la pizza <span class="px-2 py-0.5 rounded-full text-[10px] font-black bg-[#FEE2E2] text-[#B91C1C]">Obligatoire</span></div>
              <div class="grid grid-cols-3 gap-2.5">
                ${PIZZA_FORMATS.map((f, idx) => {
                  const active = kwiz.size?.id === f.id;
                  const circlePx = idx === 0 ? 'w-7 h-7' : (idx === 1 ? 'w-9 h-9' : 'w-11 h-11');
                  return `
                    <button type="button" data-kiosk-act="kwiz-size" data-idx="${idx}" class="btn-press p-3 rounded-2xl border-2 flex flex-col items-center text-center ${active ? 'bg-[#1A1A1A] border-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#FFFFFF] border-[#E2E8F0] text-[#1A1A1A]'}">
                      <span class="${circlePx} rounded-full border-2 flex items-center justify-center font-display text-xs font-extrabold mb-1.5 ${active ? 'border-current opacity-95' : 'border-[#D62828] text-[#D62828]'}">${sizeIcons[idx]}</span>
                      <div class="font-display text-sm font-extrabold leading-tight">${escapeHtml(f.name)}</div>
                      <div class="text-xs font-extrabold mt-1 ${active ? 'opacity-90' : 'text-[#D62828]'}">${f.extra > 0 ? `+${fmtEurKiosk(f.extra)}` : 'Inclus'}</div>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
            <div>
              <div class="text-xs font-extrabold uppercase tracking-wider text-[#334155] mb-2">Type de pâte</div>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                ${PIZZA_CRUSTS.map((c, idx) => {
                  const active = kwiz.crust?.id === c.id;
                  return `<button type="button" data-kiosk-act="kwiz-crust" data-idx="${idx}" class="p-3 rounded-xl border-2 text-left ${active ? 'bg-[#1A1A1A] border-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#1A1A1A]'}"><div class="text-xs font-extrabold">${escapeHtml(c.name)}</div><div class="text-[11px] font-bold mt-0.5 ${active ? 'opacity-90' : 'text-[#D62828]'}">${c.extra > 0 ? `+${fmtEurKiosk(c.extra)}` : 'Inclus'}</div></button>`;
                }).join('')}
              </div>
            </div>
            <div>
              <div class="text-xs font-extrabold uppercase tracking-wider text-[#334155] mb-2">Base</div>
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
                ${PIZZA_BASES.map((b, idx) => {
                  const active = kwiz.base?.id === b.id;
                  return `<button type="button" data-kiosk-act="kwiz-base" data-idx="${idx}" class="p-3 rounded-xl border-2 text-left ${active ? 'bg-[#1A1A1A] border-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#1A1A1A]'}"><div class="text-xs font-extrabold">${escapeHtml(b.name)}</div><div class="text-[11px] font-bold mt-0.5 ${active ? 'opacity-90' : 'text-[#D62828]'}">${b.extra > 0 ? `+${fmtEurKiosk(b.extra)}` : 'Inclus'}</div></button>`;
                }).join('')}
              </div>
            </div>
            <div>
              <div class="text-xs font-extrabold uppercase tracking-wider text-[#D62828] mb-2">Retraits gratuits (« SANS... »)</div>
              <div class="flex flex-wrap gap-2">
                ${PIZZA_REMOVALS.map(r => {
                  const active = kwiz.removals.includes(r);
                  return `<button type="button" data-kiosk-act="kwiz-removal" data-val="${escapeHtml(r)}" class="px-4 py-2.5 rounded-full text-xs font-extrabold border-2 ${active ? 'bg-[#D62828] border-[#D62828] text-[#FFFFFF]' : 'bg-[#FFFFFF] border-[#E2E8F0] text-[#1A1A1A]'}">${active ? '✕ ' : ''}${escapeHtml(r)}</button>`;
                }).join('')}
              </div>
            </div>
            <div>
              <div class="text-xs font-extrabold uppercase tracking-wider text-[#334155] mb-2">Suppléments gourmet (100 % sans porc)</div>
              ${kwizRenderExtrasCounterList(PIZZA_SUPPLEMENTS.flatMap(g => g.items))}
            </div>
          `;
        } else if (kwiz.role === 'burger' || kwiz.role === 'panuozzo') {
          if (kwizHasBeef(kwiz.prod)) {
            html += `
              <div>
                <div class="text-xs font-extrabold uppercase tracking-wider text-[#334155] mb-2">Cuisson du steak pur bœuf (obligatoire)</div>
                <div class="grid grid-cols-2 gap-3">
                  ${['À point', 'Bien cuit'].map(ck => {
                    const active = kwiz.cooking === ck;
                    return `<button type="button" data-kiosk-act="kwiz-cooking" data-val="${escapeHtml(ck)}" class="btn-press p-4 rounded-2xl border-2 text-base font-extrabold ${active ? 'bg-[#1A1A1A] border-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#1A1A1A]'}">${active ? '✓ ' : ''}🔥 ${ck}</button>`;
                  }).join('')}
                </div>
              </div>
            `;
          }
          if (kwiz.role === 'panuozzo') {
            html += `
              <div>
                <div class="text-xs font-extrabold uppercase tracking-wider text-[#334155] mb-2">Sauce dans le Panuozzo / Wrap</div>
                <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  ${PANUOZZO_SAUCES.map(sc => {
                    const active = kwiz.dishSauce === sc;
                    return `<button type="button" data-kiosk-act="kwiz-dish-sauce-clr" data-val="${escapeHtml(sc)}" class="p-3 rounded-xl border-2 text-xs font-extrabold ${active ? 'bg-[#1A1A1A] border-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#1A1A1A]'}">${active ? '✓ ' : ''}${sc}</button>`;
                  }).join('')}
                </div>
              </div>
            `;
          }
          const remList = kwiz.role === 'burger' ? KWIZ_BURGER_REMOVALS : PANUOZZO_REMOVALS;
          const extList = kwiz.role === 'burger' ? KWIZ_BURGER_EXTRAS : PANUOZZO_EXTRAS;
          const pickedBurgerSauces = Array.isArray(kwiz.burgerSauces) ? kwiz.burgerSauces : [];
          html += `
            <div>
              <div class="text-xs font-extrabold uppercase tracking-wider text-[#334155] mb-2 flex items-center gap-2">Sauces Burger (max 2) <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F1F5F9] text-[#475569]">Optionnel (${pickedBurgerSauces.length}/2)</span></div>
              <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                ${KWIZ_BURGER_SAUCES.map(sc => {
                  const active = pickedBurgerSauces.includes(sc);
                  return `<button type="button" data-kiosk-act="kwiz-burger-sauce" data-val="${escapeHtml(sc)}" class="p-3 rounded-xl border-2 text-xs font-extrabold ${active ? 'bg-[#1A1A1A] border-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#1A1A1A]'}">${active ? '✓ ' : ''}${sc}</button>`;
                }).join('')}
              </div>
            </div>
            <div>
              <div class="text-xs font-extrabold uppercase tracking-wider text-[#D62828] mb-2">Retraits gratuits (« SANS... »)</div>
              <div class="flex flex-wrap gap-2">
                ${remList.map(r => {
                  const active = kwiz.removals.includes(r);
                  return `<button type="button" data-kiosk-act="kwiz-removal" data-val="${escapeHtml(r)}" class="px-4 py-2.5 rounded-full text-xs font-extrabold border-2 ${active ? 'bg-[#D62828] border-[#D62828] text-[#FFFFFF]' : 'bg-[#FFFFFF] border-[#E2E8F0] text-[#1A1A1A]'}">${active ? '✕ ' : ''}${r}</button>`;
                }).join('')}
              </div>
            </div>
            <div>
              <div class="text-xs font-extrabold uppercase tracking-wider text-[#334155] mb-2 flex items-center gap-2">Suppléments Burger <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#F1F5F9] text-[#475569]">Optionnel</span></div>
              ${kwizRenderExtrasCounterList(extList)}
            </div>
          `;
        } else if (kwiz.role === 'bistrot') {
          html += `
            <div>
              <div class="text-xs font-extrabold uppercase tracking-wider text-[#334155] mb-2">Sauce / Assaisonnement</div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                ${KWIZ_BISTROT_SAUCES.map(sc => {
                  const active = kwiz.dishSauce === sc;
                  return `<button type="button" data-kiosk-act="kwiz-dish-sauce" data-val="${escapeHtml(sc)}" class="p-3 rounded-xl border-2 text-left text-xs font-extrabold ${active ? 'bg-[#1A1A1A] border-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#1A1A1A]'}">${active ? '✓ ' : ''}${escapeHtml(sc)}</button>`;
                }).join('')}
              </div>
            </div>
            <div>
              <div class="text-xs font-extrabold uppercase tracking-wider text-[#D62828] mb-2">Retraits gratuits (« SANS... »)</div>
              <div class="flex flex-wrap gap-2">
                ${KWIZ_BISTROT_REMOVALS.map(r => {
                  const active = kwiz.removals.includes(r);
                  return `<button type="button" data-kiosk-act="kwiz-removal" data-val="${escapeHtml(r)}" class="px-4 py-2.5 rounded-full text-xs font-extrabold border-2 ${active ? 'bg-[#D62828] border-[#D62828] text-[#FFFFFF]' : 'bg-[#FFFFFF] border-[#E2E8F0] text-[#1A1A1A]'}">${active ? '✕ ' : ''}${r}</button>`;
                }).join('')}
              </div>
            </div>
            <div>
              <div class="text-xs font-extrabold uppercase tracking-wider text-[#334155] mb-2">Suppléments Bistrot</div>
              ${kwizRenderExtrasCounterList(KWIZ_BISTROT_EXTRAS)}
            </div>
          `;
        } else if (kwiz.role === 'side') {
          const maxInc = kwizIncludedSauceLimit(kwiz.prod, kwiz.role);
          html += `
            <div>
              <div class="flex items-center justify-between mb-2">
                <span class="text-xs font-extrabold uppercase tracking-wider text-[#1A1A1A]">Sauces incluses gratuites</span>
                <span class="px-3 py-1 rounded-full text-xs font-black bg-[#DCFCE7] text-[#166534]">${kwiz.includedSauces.length} / ${maxInc} sauces choisies</span>
              </div>
              <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                ${KWIZ_INCLUDED_SAUCES.map(sc => {
                  const active = kwiz.includedSauces.includes(sc);
                  return `<button type="button" data-kiosk-act="kwiz-inc-sauce" data-val="${escapeHtml(sc)}" class="p-3.5 rounded-2xl border-2 text-left text-xs font-extrabold ${active ? 'bg-[#1A1A1A] border-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#1A1A1A]'}">${active ? '✓ ' : ''}${escapeHtml(sc)}<span class="block text-[10px] opacity-70">Gratuite</span></button>`;
                }).join('')}
              </div>
            </div>
            <div>
              <div class="text-xs font-extrabold uppercase tracking-wider text-[#334155] mb-2">Sauces supplémentaires (+0,50 € / pot)</div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                ${KWIZ_INCLUDED_SAUCES.map(sc => {
                  const qty = kwiz.extraSauceCounts[sc]?.qty || 0;
                  const escName = sc.replace(/'/g, "\\'");
                  return `
                    <div class="flex items-center justify-between p-2.5 rounded-xl border ${qty > 0 ? 'bg-[#FEF2F2] border-[#D62828]' : 'bg-[#F8FAFC] border-[#E2E8F0]'}">
                      <span class="text-xs font-bold text-[#1A1A1A]">${escapeHtml(sc)} <span class="text-[#D62828]">+0,50 €</span></span>
                      <div class="flex items-center gap-1.5">
                        <button type="button" data-kiosk-act="kwiz-inc-ex-sauce" data-name="${escapeHtml(sc)}" data-delta="-1" class="w-8 h-8 rounded-lg bg-[#FFFFFF] border font-extrabold text-sm">-</button>
                        <span class="w-4 text-center text-xs font-extrabold">${qty}</span>
                        <button type="button" data-kiosk-act="kwiz-inc-ex-sauce" data-name="${escapeHtml(sc)}" data-delta="1" class="w-8 h-8 rounded-lg bg-[#1A1A1A] text-[#FFFFFF] font-extrabold text-sm">+</button>
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </div>
          `;
        } else if (kwiz.role === 'sundae' || kwiz.role === 'milkshake') {
          const flList = kwiz.role === 'sundae' ? KWIZ_SUNDAE_TOPPINGS : MILKSHAKE_FLAVORS;
          html += `
            <div>
              <div class="text-xs font-extrabold uppercase tracking-wider text-[#334155] mb-2">${kwiz.role === 'sundae' ? 'Nappage au choix (obligatoire)' : 'Parfum au choix (obligatoire)'}</div>
              <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                ${flList.map(fl => {
                  const active = kwiz.flavor === fl;
                  return `<button type="button" data-kiosk-act="kwiz-flavor" data-val="${escapeHtml(fl)}" class="btn-press p-4 rounded-2xl border-2 text-xs font-extrabold ${active ? 'bg-[#1A1A1A] border-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#1A1A1A]'}">${active ? '✓ ' : ''}${escapeHtml(fl)}</button>`;
                }).join('')}
              </div>
            </div>
            <div>
              <div class="text-xs font-extrabold uppercase tracking-wider text-[#334155] mb-2">Crème Chantilly</div>
              <div class="grid grid-cols-2 gap-2.5">
                ${['Avec Chantilly', 'Sans Chantilly'].map(ch => {
                  const active = kwiz.chantilly === ch;
                  return `<button type="button" data-kiosk-act="kwiz-chantilly" data-val="${escapeHtml(ch)}" class="p-4 rounded-2xl border-2 text-xs font-extrabold ${active ? 'bg-[#1A1A1A] border-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#1A1A1A]'}">${active ? '✓ ' : ''}${ch}</button>`;
                }).join('')}
              </div>
            </div>
          `;
        }

        if (['pizza', 'burger', 'panuozzo', 'bistrot'].includes(kwiz.role)) {
          html += `
            <div>
              <div class="text-xs font-extrabold uppercase tracking-wider text-[#334155] mb-1.5">Note cuisine (optionnel)</div>
              <input type="text" maxlength="80" value="${escapeHtml(kwiz.note)}" data-kiosk-input="kwiz-note" placeholder="Ex: Bien cuit, sauce à part, non coupée..." class="w-full p-3.5 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-semibold outline-none focus:border-[#D62828]">
            </div>
          `;
        }
      } else if (curStep.key === 'side') {
        // ÉTAPE 3 MENU : ACCOMPAGNEMENT (AUTO-AVANCEMENT 250ms)
        html += `
          <div>
            <h4 class="font-display text-2xl font-black text-[#1A1A1A] mb-1">Choisissez votre accompagnement</h4>
            <p class="text-xs sm:text-sm text-[#334155] font-semibold mb-4">Un tap suffit — passage automatique à la boisson</p>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              ${KWIZ_MENU_SIDES.map((sd, idx) => {
                const active = kwiz.menuSide?.id === sd.id;
                const sImg = getKwizMenuSideImage(sd);
                return `
                  <button type="button" data-kiosk-act="kwiz-pick-side" data-idx="${idx}" class="relative p-3.5 rounded-2xl border-2 text-left flex items-center gap-3.5 cursor-pointer ${active ? 'bg-[#F0FDF4] border-[#16A34A] ring-4 ring-[#16A34A]/20' : 'bg-[#FFFFFF] border-[#E2E8F0] hover:border-[#D62828] shadow-sm'}">
                    ${active ? `<span class="ph-check-pop absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-[#16A34A] text-[#FFFFFF] flex items-center justify-center font-black text-sm shadow">✓</span>` : ''}
                    ${sImg ? `<img src="${escapeHtml(sImg)}" alt="" class="w-16 h-16 rounded-xl object-cover shrink-0 bg-[#F7F7F8]">` : `<span class="w-16 h-16 rounded-xl bg-[#F7F7F8] flex items-center justify-center text-2xl shrink-0">🍟</span>`}
                    <div class="min-w-0 flex-1 pr-6">
                      <div class="font-display text-base font-extrabold text-[#1A1A1A] leading-tight">${escapeHtml(sd.name)}</div>
                      <div class="text-xs font-extrabold mt-1 ${sd.extra > 0 ? 'text-[#D62828]' : 'text-[#16A34A]'}">${sd.extra > 0 ? `+${fmtEurKiosk(sd.extra)}` : '✓ Inclus dans le menu'}</div>
                    </div>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        `;
      } else if (curStep.key === 'drink') {
        // ÉTAPE 4 MENU : BOISSON (AUTO-AVANCEMENT 250ms)
        const drinks = getFormulaDrinks('individual');
        html += `
          <div>
            <h4 class="font-display text-2xl font-black text-[#1A1A1A] mb-1">Choisissez votre boisson fraîche</h4>
            <p class="text-xs sm:text-sm text-[#334155] font-semibold mb-4">Un tap suffit — passage automatique aux sauces</p>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              ${drinks.map(d => {
                const active = kwiz.menuDrink?.id === d.id;
                const img = d.images?.length ? d.images[0].src : '';
                const dn = normText(d.name);
                const extra = (dn.includes('red bull') || dn.includes('50cl')) ? 0.50 : (/1[.,]25\s*l|\b1\s*l\b/i.test(dn) ? 1.50 : 0);
                return `
                  <button type="button" data-kiosk-act="kwiz-pick-drink" data-id="${d.id}" class="relative p-3 rounded-2xl border-2 text-left flex items-center gap-3.5 cursor-pointer ${active ? 'bg-[#F0FDF4] border-[#16A34A] ring-4 ring-[#16A34A]/20' : 'bg-[#FFFFFF] border-[#E2E8F0] hover:border-[#D62828] shadow-sm'}">
                    ${active ? `<span class="ph-check-pop absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-[#16A34A] text-[#FFFFFF] flex items-center justify-center font-black text-sm shadow">✓</span>` : ''}
                    ${img ? `<img src="${escapeHtml(img)}" alt="" class="w-14 h-14 rounded-xl object-cover shrink-0 bg-[#F7F7F8]">` : '<span class="w-14 h-14 rounded-xl bg-[#F7F7F8] flex items-center justify-center text-2xl shrink-0">🥤</span>'}
                    <div class="min-w-0 flex-1 pr-6">
                      <div class="font-display font-extrabold text-sm text-[#1A1A1A] truncate">${escapeHtml(d.name)}</div>
                      <div class="text-xs font-extrabold mt-0.5 ${extra > 0 ? 'text-[#D62828]' : 'text-[#16A34A]'}">${extra > 0 ? `+${fmtEurKiosk(extra)}` : '✓ Incluse'}</div>
                    </div>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        `;
      } else if (curStep.key === 'sauces') {
        // ÉTAPE 5 MENU : SAUCES INCLUSES (MULTI-CHOIX AVEC COMPTEUR CLAIR)
        html += `
          <div>
            <div class="flex items-center justify-between gap-2 mb-3">
              <div>
                <h4 class="font-display text-2xl font-black text-[#1A1A1A]">Vos 2 sauces incluses</h4>
                <p class="text-xs text-[#334155] font-semibold">Sélectionnez jusqu'à 2 sauces offertes puis validez</p>
              </div>
              <span class="px-3.5 py-1.5 rounded-full text-xs font-black shrink-0 ${kwiz.includedSauces.length >= 2 ? 'bg-[#DCFCE7] text-[#166534]' : 'bg-[#FEF3C7] text-[#92400E]'}">${kwiz.includedSauces.length} / 2 sauces choisies</span>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mb-5">
              ${KWIZ_INCLUDED_SAUCES.map(sc => {
                const active = kwiz.includedSauces.includes(sc);
                return `<button type="button" data-kiosk-act="kwiz-inc-sauce" data-val="${escapeHtml(sc)}" class="relative p-3.5 rounded-2xl border-2 text-left text-xs font-extrabold ${active ? 'bg-[#1A1A1A] border-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#1A1A1A]'}">${active ? '✓ ' : ''}${escapeHtml(sc)}<span class="block text-[10px] opacity-75">Gratuite</span></button>`;
              }).join('')}
            </div>

            <div class="text-xs font-extrabold uppercase tracking-wider text-[#334155] mb-2">Sauces supplémentaires (+0,50 € / pot)</div>
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              ${KWIZ_INCLUDED_SAUCES.map(sc => {
                const qty = kwiz.extraSauceCounts[sc]?.qty || 0;
                const escName = sc.replace(/'/g, "\\'");
                return `
                  <div class="flex items-center justify-between p-2.5 rounded-xl border ${qty > 0 ? 'bg-[#FEF2F2] border-[#D62828]' : 'bg-[#F8FAFC] border-[#E2E8F0]'}">
                    <span class="text-xs font-bold text-[#1A1A1A]">${escapeHtml(sc)} <span class="text-[#D62828]">+0,50 €</span></span>
                    <div class="flex items-center gap-1.5">
                      <button type="button" data-kiosk-act="kwiz-inc-ex-sauce" data-name="${escapeHtml(sc)}" data-delta="-1" class="w-8 h-8 rounded-lg bg-[#FFFFFF] border font-extrabold text-sm">-</button>
                      <span class="w-4 text-center text-xs font-extrabold">${qty}</span>
                      <button type="button" data-kiosk-act="kwiz-inc-ex-sauce" data-name="${escapeHtml(sc)}" data-delta="1" class="w-8 h-8 rounded-lg bg-[#1A1A1A] text-[#FFFFFF] font-extrabold text-sm">+</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        `;
      }

      body.innerHTML = html;
      if (sc) sc.scrollTop = stepChanged ? 0 : prevScroll;
    }

    function kioskWizPrev() {
      clearKwizAutoAdvance();
      if (!kwiz || kwiz.step <= 0) return;
      kwiz.dir = 'prev';
      kwiz.step -= 1;
      kwizClearError();
      renderKioskWiz();
      const sc = document.getElementById('kwiz-scroll');
      if (sc) sc.scrollTop = 0;
    }

    function kioskWizNext() {
      clearKwizAutoAdvance();
      if (!kwiz) return;
      const steps = kwizGetSteps();
      const curStep = steps[kwiz.step] || steps[0];

      // Validation inline sans alert()
      if (curStep.key === 'mode') {
        if (!kwiz.menuTier) {
          kwizShowError('Touchez une formule ci-dessus (Menu Normal, Menu Maxi XL ou Plat Seul) pour continuer.');
          return;
        }
      } else if (curStep.key === 'customize') {
        if ((kwiz.role === 'burger' || kwiz.role === 'panuozzo') && kwizHasBeef(kwiz.prod) && !kwiz.cooking) {
          kwizShowError('Choix requis : sélectionnez la cuisson de votre steak bœuf (À point ou Bien cuit).');
          return;
        }
        if ((kwiz.role === 'sundae' || kwiz.role === 'milkshake') && !kwiz.flavor) {
          kwizShowError('Choix requis : sélectionnez un parfum / nappage.');
          return;
        }
        if (kwiz.role === 'side' && kwiz.includedSauces.length === 0) {
          kwizShowError('Choix requis : sélectionnez au moins 1 sauce gratuite incluse.');
          return;
        }
      } else if (curStep.key === 'side' && !kwiz.menuSide) {
        kwizShowError('Touchez votre accompagnement pour passer à la boisson.');
        return;
      } else if (curStep.key === 'drink' && !kwiz.menuDrink) {
        kwizShowError('Touchez votre boisson fraîche pour passer aux sauces.');
        return;
      }

      if (kwiz.step < steps.length - 1) {
        kwiz.dir = 'next';
        kwiz.step += 1;
        kwizClearError();
        renderKioskWiz();
        const sc = document.getElementById('kwiz-scroll');
        if (sc) sc.scrollTop = 0;
        return;
      }

      // FINALIZE & ADD TO CART
      const baseProdPrice = parseFloat(kwiz.prod.price) || 0;
      const { optionExtra, total } = kwizComputeTotal();
      const isMenu = kwizMenuEligible(kwiz.role) && kwiz.menuTier && kwiz.menuTier !== 'seul';
      const menuTierLabel = isMenu ? (kwiz.menuTier === 'maxi' ? 'Menu Maxi / XL' : 'Menu Normal') : '';

      const extrasArr = [];
      Object.entries(kwiz.extraCounts).forEach(([name, entry]) => {
        if (entry && entry.qty > 0) extrasArr.push(entry.qty > 1 ? `${name} (x${entry.qty})` : name);
      });
      Object.entries(kwiz.extraSauceCounts).forEach(([name, entry]) => {
        if (entry && entry.qty > 0) {
          const lbl = /^(sauce|huile)\b/i.test(name) ? name : `Sauce ${name}`;
          extrasArr.push(entry.qty > 1 ? `${lbl} (x${entry.qty})` : lbl);
        }
      });

      const incSauceLabel = isMenu
        ? kwiz.includedSauces.join(', ')
        : (kwiz.role === 'side' ? kwiz.includedSauces.join(', ') : (kwiz.dishSauce || ''));

      const sizeVal = kwiz.role === 'pizza' ? (kwiz.size?.name || '') : '';
      const crustVal = kwiz.role === 'pizza' ? (kwiz.crust?.name || '') : '';
      const baseVal = kwiz.role === 'pizza' ? (kwiz.base?.name || '') : '';
      const flavorVal = (kwiz.role === 'sundae' || kwiz.role === 'milkshake') ? kwiz.flavor : '';
      const chantillyVal = (kwiz.role === 'sundae' || kwiz.role === 'milkshake') ? kwiz.chantilly : '';
      const menuSideName = isMenu ? (kwiz.menuSide?.name || '') : '';
      const menuDrinkName = isMenu ? (kwiz.menuDrink?.name || '') : '';
      const displayName = isMenu ? `${kwiz.prod.name} (${menuTierLabel})` : kwiz.prod.name;
      const noteVal = (kwiz.note || '').trim();

      const rowKey = [
        kwiz.prod.id, menuTierLabel, sizeVal, crustVal, baseVal,
        kwiz.cooking, menuSideName, menuDrinkName, incSauceLabel,
        flavorVal, chantillyVal, kwiz.removals.join(','), extrasArr.join(','), noteVal
      ].join('|');

      const configured = {
        rowId: rowKey,
        productId: kwiz.prod.id,
        name: displayName,
        size: sizeVal,
        crust: crustVal,
        base: baseVal,
        cooking: kwiz.cooking || '',
        menuTier: menuTierLabel,
        menuSide: menuSideName,
        menuDrink: menuDrinkName,
        includedSauce: incSauceLabel,
        flavor: flavorVal,
        chantilly: chantillyVal,
        removals: [...kwiz.removals],
        extras: extrasArr,
        toppings: extrasArr,
        note: noteVal,
        skip_oven: isSkipOvenProduct(kwiz.prod),
        categoryType: kwiz.role,
        baseUnitPrice: baseProdPrice,
        optionExtra,
        price: kwiz.callback ? Math.round((baseProdPrice + optionExtra) * 100) / 100 : total,
        qty: 1
      };

      const cb = kwiz.callback;
      const srcEl = document.getElementById('kwiz-next') || kwiz.triggerEl;
      const imgUrl = kwiz.prod.images?.length ? kwiz.prod.images[0].src : '';
      closeKioskWiz();

      if (cb) {
        cb(configured);
        return;
      }

      const existing = cart.find(x => x.rowId === configured.rowId && !x.bundleGroupId);
      if (existing) existing.qty += 1;
      else cart.push(configured);

      kioskFlyToCart(srcEl, imgUrl);
      renderCart();
      showToast(`${configured.name} AJOUTÉ`);
    }

    // CONFIGURATEUR 5 ÉTAPES (STYLE BRUT RECTANGULAIRE)
    function getStepFlowStart() { return customSkipMenuStep ? 1 : 0; }

    function getStepTitleAndRatio() {
      if (customSkipMenuStep) {
        const displayIdx = Math.max(1, customStep);
        return { label: `ÉTAPE ${displayIdx} / 4`, pct: `${(displayIdx / 4) * 100}%` };
      }
      const displayIdx = customStep + 1;
      return { label: `ÉTAPE ${displayIdx} / 5`, pct: `${(displayIdx / 5) * 100}%` };
    }

    function getSoloFormulaDrinks() { return getFormulaDrinks('individual'); }

    function getAvailableExtraSauces() {
      const catalogSauces = catalog
        .filter(p => getProductRole(p) === 'sauce' && p.stock_status !== 'outofstock')
        .map(p => ({ id: p.id, name: p.name, price: parseFloat(p.price) || 0 }));
      return catalogSauces.length ? catalogSauces : FALLBACK_EXTRA_SAUCES.map(s => ({ id: 0, ...s }));
    }

    function computeCustomOptionExtra() {
      const sizeEx = customState.size ? customState.size.extra : 0;
      const crustEx = customState.crust ? customState.crust.extra : 0;
      const baseEx = customState.base ? customState.base.extra : 0;
      const toppingsEx = customState.extras.reduce((s, ex) => s + (parseFloat(ex.price) || 0), 0);
      const sauceEx = customState.extraSauces.reduce((s, sc) => s + (parseFloat(sc.price) || 0), 0);
      return Math.round((sizeEx + crustEx + baseEx + toppingsEx + sauceEx) * 100) / 100;
    }

    function computeCustomLiveDisplayTotal() {
      const optionExtra = computeCustomOptionExtra();
      if (customModalCallback) return { optionExtra, displayTotal: optionExtra };
      if (customState.inMenuSolo) {
        const soloProd = findCatalogProductByName('Menu Solo');
        const baseTarget = soloProd ? (parseFloat(soloProd.price) || 18.90) : 18.90;
        return { optionExtra, displayTotal: Math.round((baseTarget + optionExtra) * 100) / 100 };
      }
      const baseProd = parseFloat(currentCustomProd?.price || 0) || 0;
      return { optionExtra, displayTotal: Math.round((baseProd + optionExtra) * 100) / 100 };
    }

    function updateCustomLivePrice() {
      const { optionExtra, displayTotal } = computeCustomLiveDisplayTotal();
      const liveEl = document.getElementById('custom-live-price');
      if (liveEl) {
        liveEl.innerText = customModalCallback
          ? (optionExtra > 0 ? `+${optionExtra.toFixed(2)} EUR` : 'INCLUS')
          : `${displayTotal.toFixed(2)} EUR`;
      }
      const nextBtn = document.getElementById('custom-next-btn');
      if (nextBtn) {
        if (customStep === 4) {
          nextBtn.innerText = customModalCallback
            ? (optionExtra > 0 ? `Valider (+${optionExtra.toFixed(2)} EUR)` : 'Valider cette pizza')
            : `Ajouter au panier (${displayTotal.toFixed(2)} EUR)`;
          nextBtn.className = 'btn-press flex-1 py-3.5 bg-[#D62828] hover:bg-[#B91C1C] text-[#FFFFFF] font-display text-base sm:text-lg font-bold rounded-xl';
        } else {
          nextBtn.innerText = 'Suivant';
          nextBtn.className = 'btn-press flex-1 py-3.5 bg-[#D62828] hover:bg-[#B91C1C] text-[#FFFFFF] font-display text-base sm:text-lg font-bold rounded-xl';
        }
      }
    }

    function renderCustomStepModal() {
      const { label, pct } = getStepTitleAndRatio();
      document.getElementById('custom-step-badge').innerText = label;
      document.getElementById('custom-progress-fill').style.width = pct;

      const labels = customSkipMenuStep
        ? [
            { idx: 1, txt: '01. FORMAT' },
            { idx: 2, txt: '02. BASE/SANS' },
            { idx: 3, txt: '03. EXTRAS' },
            { idx: 4, txt: '04. SAUCES/NOTE' }
          ]
        : [
            { idx: 0, txt: '01. MENU ?' },
            { idx: 1, txt: '02. FORMAT' },
            { idx: 2, txt: '03. BASE/SANS' },
            { idx: 3, txt: '04. EXTRAS' },
            { idx: 4, txt: '05. SAUCES/NOTE' }
          ];

      const stepper = document.getElementById('custom-stepper-pills');
      stepper.className = `grid ${customSkipMenuStep ? 'grid-cols-4' : 'grid-cols-5'} gap-1.5 mt-2.5`;
      stepper.innerHTML = labels.map(st => {
        const isCur = customStep === st.idx;
        const isDone = customStep > st.idx;
        return `
          <button type="button" data-kiosk-act="jump-custom-step" data-idx="${st.idx}" class="py-2 px-1.5 rounded-lg text-[10px] font-bold uppercase text-center transition ${isCur ? 'bg-[#D62828] text-[#FFFFFF]' : (isDone ? 'bg-[#FEF2F2] text-[#D62828]' : 'bg-[#F7F7F8] text-[#334155]')}">
            ${escapeHtml(st.txt)}
          </button>
        `;
      }).join('');

      document.getElementById('custom-prev-btn').style.visibility = customStep <= getStepFlowStart() ? 'hidden' : 'visible';
      const body = document.getElementById('custom-step-body');
      const customScroll = body?.parentElement;
      const prevCustomScroll = customScroll ? customScroll.scrollTop : 0;
      const customStepChanged = (window._phLastCustomStep !== customStep);
      window._phLastCustomStep = customStep;
      if (body) {
        body.classList.remove('kwiz-anim-next', 'kwiz-same-step');
        body.classList.add(customStepChanged ? 'kwiz-anim-next' : 'kwiz-same-step');
      }

      if (customStep === 0) {
        const basePriceNum = parseFloat(currentCustomProd?.price || 0) || 0;
        const basePrice = basePriceNum.toFixed(2);
        const drinks = getSoloFormulaDrinks();
        const desserts = catalog.filter(p => getProductRole(p) === 'dessert' && p.stock_status !== 'outofstock');
        const curDrinkPrice = parseFloat(drinks.find(d => d.id === customState.soloDrinkId)?.price || drinks[0]?.price || 3.50);
        const curDessertPrice = parseFloat(desserts.find(ds => ds.id === customState.soloDessertId)?.price || desserts[0]?.price || 5.90);
        const soloSavings = Math.max(0, Math.round((basePriceNum + curDrinkPrice + curDessertPrice - 18.90) * 100) / 100);

        body.innerHTML = `
          <h4 class="font-display text-xl font-extrabold text-[#1A1A1A] mb-1">Pizza seule ou en Menu Solo ?</h4>
          <p class="text-xs text-[#334155] font-medium mb-4">Menu Solo = Pizza + Boisson + Dessert pour 18,90 €</p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5 mb-5">
            <button type="button" data-kiosk-act="pick-custom-menu" data-val="false" class="btn-press p-5 rounded-2xl text-left transition ${!customState.inMenuSolo ? 'bg-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#1A1A1A]'}">
              <div class="flex items-center justify-between mb-2">
                <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full ${!customState.inMenuSolo ? 'bg-white/15 text-[#FFFFFF]' : 'bg-[#F7F7F8] text-[#334155]'}">À l'unité</span>
                ${!customState.inMenuSolo ? SVG_CHECK : ''}
              </div>
              <div class="font-display text-xl font-extrabold">Pizza seule</div>
              <div class="text-xs font-bold mt-1 ${!customState.inMenuSolo ? 'text-white/85' : 'text-[#D62828]'}">${basePrice} EUR</div>
            </button>
            <button type="button" data-kiosk-act="pick-custom-menu" data-val="true" class="btn-press p-5 rounded-2xl text-left transition ${customState.inMenuSolo ? 'bg-[#D62828] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#1A1A1A]'}">
              <div class="flex items-center justify-between mb-2">
                <span class="bg-[#FEF3C7] text-[#92400E] rounded-full text-[11px] font-bold px-2.5 py-0.5">
                  ${soloSavings > 0 ? `Économie ${soloSavings.toFixed(2)} €` : 'Formule'}
                </span>
                ${customState.inMenuSolo ? SVG_CHECK : ''}
              </div>
              <div class="font-display text-xl font-extrabold">En Menu Solo</div>
              <div class="text-xs font-bold mt-1 ${customState.inMenuSolo ? 'text-white/90' : 'text-[#334155]'}">18,90 € (Pizza + Boisson + Dessert)</div>
            </button>
          </div>
          ${customState.inMenuSolo ? `
            <div class="space-y-4 bg-[#FFFFFF] rounded-2xl p-4 shadow-[0_6px_18px_rgba(0,0,0,0.04)]">
              <div id="cfg-group-solo-drink">
                <p class="font-display text-base font-extrabold text-[#1A1A1A] mb-2">Boisson (33cl / 50cl) <span class="text-[#D62828]">*</span></p>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  ${drinks.map(d => {
                    const active = customState.soloDrinkId === d.id;
                    return `
                      <button type="button" data-kiosk-act="pick-custom-drink" data-id="${d.id}" class="btn-press-flat p-3 rounded-xl text-left text-xs font-bold flex items-center justify-between ${active ? 'bg-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#F7F7F8] hover:bg-[#ECECEF] text-[#1A1A1A]'}">
                        <span>${escapeHtml(d.name)}</span>
                        ${active ? SVG_CHECK : ''}
                      </button>
                    `;
                  }).join('')}
                </div>
              </div>
              <div id="cfg-group-solo-dessert">
                <p class="font-display text-base font-extrabold text-[#1A1A1A] mb-2">Dessert au choix <span class="text-[#D62828]">*</span></p>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  ${desserts.map(ds => {
                    const active = customState.soloDessertId === ds.id;
                    return `
                      <button type="button" data-kiosk-act="pick-custom-dessert" data-id="${ds.id}" class="btn-press-flat p-3 rounded-xl text-left text-xs font-bold flex items-center justify-between ${active ? 'bg-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#F7F7F8] hover:bg-[#ECECEF] text-[#1A1A1A]'}">
                        <span>${escapeHtml(ds.name)}</span>
                        ${active ? SVG_CHECK : ''}
                      </button>
                    `;
                  }).join('')}
                </div>
              </div>
            </div>
          ` : ''}
        `;
      } else if (customStep === 1) {
        body.innerHTML = `
          <div class="space-y-6">
            <div id="cfg-group-size">
              <h4 class="font-display text-lg font-extrabold text-[#1A1A1A] mb-3">1. Format de la pizza <span class="text-[#D62828]">*</span></h4>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                ${PIZZA_FORMATS.map(fmt => {
                  const active = customState.size?.id === fmt.id;
                  return `
                    <button type="button" data-kiosk-act="pick-size" data-val="${escapeHtml(fmt.id)}" class="btn-press p-4 rounded-2xl text-left transition ${active ? 'bg-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#1A1A1A]'}">
                      <div class="flex justify-between items-center">
                        <span class="font-display text-lg font-extrabold">${fmt.name}</span>
                        ${active ? SVG_CHECK : ''}
                      </div>
                      <div class="text-xs mt-1 ${active ? 'text-white/75' : 'text-[#334155]'}">${fmt.desc}</div>
                      <div class="text-xs font-extrabold mt-2.5 ${active ? 'text-[#FCD34D]' : 'text-[#D62828]'}">${fmt.extra > 0 ? `+${fmt.extra.toFixed(2)} €` : 'Inclus'}</div>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
            <div id="cfg-group-crust">
              <h4 class="font-display text-lg font-extrabold text-[#1A1A1A] mb-3">2. Type de pâte <span class="text-[#D62828]">*</span></h4>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                ${PIZZA_CRUSTS.map(cr => {
                  const active = customState.crust?.id === cr.id;
                  return `
                    <button type="button" data-kiosk-act="pick-crust" data-val="${escapeHtml(cr.id)}" class="btn-press p-4 rounded-2xl text-left transition ${active ? 'bg-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#1A1A1A]'}">
                      <div class="flex justify-between items-center">
                        <span class="font-display text-lg font-extrabold">${escapeHtml(cr.name)}</span>
                        ${active ? SVG_CHECK : ''}
                      </div>
                      <div class="text-xs mt-1 ${active ? 'text-white/75' : 'text-[#334155]'}">${escapeHtml(cr.desc)}</div>
                      <div class="text-xs font-extrabold mt-2.5 ${active ? 'text-[#FCD34D]' : 'text-[#D62828]'}">${cr.extra > 0 ? `+${cr.extra.toFixed(2)} €` : 'Inclus'}</div>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
          </div>
        `;
      } else if (customStep === 2) {
        body.innerHTML = `
          <div class="space-y-6">
            <div id="cfg-group-base">
              <h4 class="font-display text-lg font-extrabold text-[#1A1A1A] mb-3">1. Base au choix <span class="text-[#D62828]">*</span></h4>
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
                ${PIZZA_BASES.map(b => {
                  const active = customState.base?.id === b.id;
                  return `
                    <button type="button" data-kiosk-act="pick-base" data-val="${escapeHtml(b.id)}" class="btn-press p-4 rounded-2xl text-left transition ${active ? 'bg-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#1A1A1A]'}">
                      <div class="flex justify-between items-center mb-1.5">
                        <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${active ? 'bg-white/15 text-[#FFFFFF]' : 'bg-[#F7F7F8] text-[#334155]'}">${escapeHtml(b.tag)}</span>
                        ${active ? SVG_CHECK : ''}
                      </div>
                      <div class="font-bold text-xs leading-tight">${escapeHtml(b.name)}</div>
                      <div class="text-xs font-extrabold mt-2 ${active ? 'text-[#FCD34D]' : 'text-[#D62828]'}">${b.extra > 0 ? `+${b.extra.toFixed(2)} €` : 'Inclus'}</div>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
            <div>
              <h4 class="font-display text-lg font-extrabold text-[#D62828] mb-1">2. Retraits gratuits « Sans… »</h4>
              <p class="text-xs text-[#334155] font-medium mb-3">Touchez les ingrédients à retirer</p>
              <div class="flex flex-wrap gap-2">
                ${PIZZA_REMOVALS.map(rem => {
                  const active = customState.removals.includes(rem);
                  return `
                    <button type="button" data-kiosk-act="toggle-removal" data-val="${escapeHtml(rem)}" class="btn-press-flat px-4 py-2 rounded-full text-xs font-bold ${active ? 'bg-[#D62828] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#1A1A1A] shadow-sm'}">
                      ${active ? 'Retiré : ' : ''}${escapeHtml(rem)}
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
          </div>
        `;
      } else if (customStep === 3) {
        body.innerHTML = `
          <div class="space-y-4">
            <h4 class="font-display text-lg font-extrabold text-[#1A1A1A]">Suppléments gourmet (100 % sans porc)</h4>
            ${PIZZA_SUPPLEMENTS.map(group => `
              <div class="bg-[#FFFFFF] rounded-2xl p-4 shadow-[0_6px_18px_rgba(0,0,0,0.04)]">
                <div class="font-display text-sm font-extrabold text-[#1A1A1A] mb-3 pb-2 border-b border-[#ECECEF]">${escapeHtml(group.group)}</div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  ${group.items.map(item => {
                    const active = customState.extras.some(e => e.name === item.name);
                    return `
                      <button type="button" data-kiosk-act="toggle-extra" data-name="${escapeHtml(item.name)}" data-price="${item.price}" class="btn-press-flat flex items-center justify-between px-4 py-3 rounded-xl text-xs font-bold ${active ? 'bg-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#F7F7F8] hover:bg-[#ECECEF] text-[#1A1A1A]'}">
                        <span class="flex items-center">${active ? SVG_CHECK : '+ '}${escapeHtml(item.name)}</span>
                        <span class="${active ? 'text-[#FCD34D]' : 'text-[#D62828]'} font-extrabold">+${item.price.toFixed(2)} €</span>
                      </button>
                    `;
                  }).join('')}
                </div>
              </div>
            `).join('')}
          </div>
        `;
      } else if (customStep === 4) {
        const extraSauces = getAvailableExtraSauces();
        const curNote = customState.note || '';
        body.innerHTML = `
          <div class="space-y-6">
            <div>
              <h4 class="font-display text-lg font-extrabold text-[#1A1A1A] mb-1">1. Sauces maison en extra</h4>
              <p class="text-xs text-[#334155] font-medium mb-3">Dips préparés sur place</p>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                ${extraSauces.map(sc => {
                  const active = customState.extraSauces.some(s => s.name === sc.name);
                  return `
                    <button type="button" data-kiosk-act="toggle-custom-sauce" data-name="${escapeHtml(sc.name)}" data-price="${sc.price}" class="btn-press-flat flex items-center justify-between px-4 py-3 rounded-xl text-xs font-bold shadow-sm ${active ? 'bg-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#1A1A1A]'}">
                      <span class="flex items-center">${active ? SVG_CHECK : '+ '}${escapeHtml(sc.name)}</span>
                      <span class="${active ? 'text-[#FCD34D]' : 'text-[#D62828]'} font-extrabold">+${sc.price.toFixed(2)} €</span>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>

            <div>
              <h4 class="font-display text-lg font-extrabold text-[#1A1A1A] mb-2">2. Note cuisine</h4>
              <div class="flex flex-wrap gap-2 mb-3">
                ${QUICK_NOTES.map(qn => {
                  const active = normText(curNote).includes(normText(qn));
                  return `
                    <button type="button" data-kiosk-act="toggle-qnote" data-val="${escapeHtml(qn)}" class="btn-press-flat px-4 py-2 rounded-full text-xs font-bold shadow-sm ${active ? 'bg-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#1A1A1A]'}">
                      ${active ? SVG_CHECK : ''}${qn}
                    </button>
                  `;
                }).join('')}
              </div>
              <input id="custom-note-input" type="text" maxlength="80" value="${escapeHtml(curNote)}" data-kiosk-input="custom-note" placeholder="Instruction spéciale (ex: Bien cuite, non coupée)" class="w-full p-3.5 bg-[#FFFFFF] border border-[#E5E7EB] rounded-xl text-xs font-semibold text-[#1A1A1A] focus:outline-none focus:border-[#D62828]">
            </div>
          </div>
        `;
      }

      updateCustomLivePrice();
      if (customScroll) customScroll.scrollTop = customStepChanged ? 0 : prevCustomScroll;
    }

    function validateCustomStep(step, renderErrors = true) {
      if (step === 0 && customState.inMenuSolo) {
        const drinks = getSoloFormulaDrinks();
        const desserts = catalog.filter(p => getProductRole(p) === 'dessert' && p.stock_status !== 'outofstock');
        if (drinks.length > 0 && !customState.soloDrinkId) {
          if (renderErrors) showInlineError('cfg-group-solo-drink', 'IL VOUS MANQUE 1 BOISSON POUR COMPLÉTER LA FORMULE');
          return false;
        }
        if (desserts.length > 0 && !customState.soloDessertId) {
          if (renderErrors) showInlineError('cfg-group-solo-dessert', 'IL VOUS MANQUE 1 DESSERT POUR COMPLÉTER LA FORMULE');
          return false;
        }
      }
      if (step === 1) {
        if (!customState.size) {
          if (renderErrors) showInlineError('cfg-group-size', 'CHOIX REQUIS : SÉLECTIONNEZ UN FORMAT DE PIZZA');
          return false;
        }
        if (!customState.crust) {
          if (renderErrors) showInlineError('cfg-group-crust', 'CHOIX REQUIS : SÉLECTIONNEZ UN TYPE DE PÂTE');
          return false;
        }
      }
      if (step === 2) {
        if (!customState.base) {
          if (renderErrors) showInlineError('cfg-group-base', 'CHOIX REQUIS : SÉLECTIONNEZ UNE BASE POUR VOTRE PIZZA');
          return false;
        }
      }
      return true;
    }

    function jumpCustomStep(idx) {
      const startStep = getStepFlowStart();
      if (idx < startStep) return;
      if (idx > customStep) {
        for (let s = customStep; s < idx; s++) {
          if (!validateCustomStep(s, false)) {
            customStep = s;
            renderCustomStepModal();
            validateCustomStep(s, true);
            return;
          }
        }
      }
      customStep = idx;
      renderCustomStepModal();
    }

    function customPrevStep() {
      if (customStep <= getStepFlowStart()) return;
      customStep -= 1;
      renderCustomStepModal();
    }

    function customNextStep() {
      if (!validateCustomStep(customStep, true)) return;
      if (customStep < 4) { customStep += 1; renderCustomStepModal(); return; }
      confirmCustomization();
    }

    function pickCustomMenuMode(isMenu) {
      customState.inMenuSolo = Boolean(isMenu);
      clearAllInlineErrors(document.getElementById('custom-step-body'));
      renderCustomStepModal();
    }
    function pickCustomSoloDrink(id) {
      customState.soloDrinkId = id;
      clearInlineError('cfg-group-solo-drink');
      renderCustomStepModal();
    }
    function pickCustomSoloDessert(id) {
      customState.soloDessertId = id;
      clearInlineError('cfg-group-solo-dessert');
      renderCustomStepModal();
    }
    function pickSize(sizeId) {
      customState.size = PIZZA_FORMATS.find(f => f.id === sizeId) || PIZZA_FORMATS[0];
      clearInlineError('cfg-group-size');
      renderCustomStepModal();
    }
    function pickCrust(crustId) {
      customState.crust = PIZZA_CRUSTS.find(c => c.id === crustId) || PIZZA_CRUSTS[0];
      clearInlineError('cfg-group-crust');
      renderCustomStepModal();
    }
    function pickBase(baseId) {
      customState.base = PIZZA_BASES.find(b => b.id === baseId) || PIZZA_BASES[0];
      clearInlineError('cfg-group-base');
      renderCustomStepModal();
    }

    function toggleRemoval(label) {
      if (customState.removals.includes(label)) customState.removals = customState.removals.filter(r => r !== label);
      else customState.removals.push(label);
      renderCustomStepModal();
    }

    function toggleExtra(name, price) {
      const idx = customState.extras.findIndex(e => e.name === name);
      if (idx >= 0) customState.extras.splice(idx, 1);
      else customState.extras.push({ name, price: parseFloat(price) || 0 });
      renderCustomStepModal();
    }

    function toggleCustomExtraSauce(name, price) {
      const idx = customState.extraSauces.findIndex(s => s.name === name);
      if (idx >= 0) customState.extraSauces.splice(idx, 1);
      else customState.extraSauces.push({ name, price: parseFloat(price) || 0 });
      renderCustomStepModal();
    }

    function toggleQuickNote(noteText) {
      const parts = (customState.note || '').split(',').map(s => s.trim()).filter(Boolean);
      const existsIdx = parts.findIndex(p => normText(p) === normText(noteText));
      if (existsIdx >= 0) parts.splice(existsIdx, 1);
      else parts.push(noteText);
      customState.note = parts.join(', ');
      renderCustomStepModal();
    }

    function findSupplementPrice(name) {
      for (const g of PIZZA_SUPPLEMENTS) {
        const match = g.items.find(i => i.name === name);
        if (match) return match.price;
      }
      return 0;
    }

    function openCustomModal(id, options = null) {
      currentCustomProd = catalog.find(p => p.id === id);
      if (!currentCustomProd || currentCustomProd.stock_status === 'outofstock') return;
      const role = getProductRole(currentCustomProd);
      if (!options?.callback && (isSkipOvenProduct(currentCustomProd) || role === 'side' || role === 'bundle')) {
        handleProductClick(currentCustomProd.id);
        return;
      }

      customModalCallback = typeof options?.callback === 'function' ? options.callback : null;
      customSkipMenuStep = Boolean(customModalCallback);
      customStep = customSkipMenuStep ? 1 : 0;

      const isWhiteBase = (currentCustomProd.categories || []).some(c => normText(c.slug) === 'pizzas-blanches');
      const defaultBase = isWhiteBase ? PIZZA_BASES[1] : PIZZA_BASES[0];
      const init = options?.initialConfig || {};

      const allExtraNames = Array.isArray(init.extras) ? init.extras.map(ex => typeof ex === 'string' ? ex : ex.name) : [];
      const sauceNames = new Set(getAvailableExtraSauces().map(s => s.name));

      customState = {
        inMenuSolo: false,
        soloDrinkId: null,
        soloDessertId: null,
        size: PIZZA_FORMATS.find(f => f.name === init.size) || null,
        crust: PIZZA_CRUSTS.find(c => c.name === init.crust) || null,
        base: PIZZA_BASES.find(b => b.name === init.base) || defaultBase,
        removals: Array.isArray(init.removals) ? [...init.removals] : [],
        extras: allExtraNames.filter(n => !sauceNames.has(n)).map(n => ({ name: n, price: findSupplementPrice(n) })),
        extraSauces: allExtraNames.filter(n => sauceNames.has(n)).map(n => ({ name: n, price: getAvailableExtraSauces().find(s => s.name === n)?.price || 0 })),
        note: init.note || ''
      };

      document.getElementById('custom-pizza-name').innerText = currentCustomProd.name;
      renderCustomStepModal();
      document.getElementById('modal-custom').classList.remove('hidden');
      document.getElementById('modal-custom').classList.add('flex');
    }

    function closeCustomModal() {
      customModalCallback = null;
      document.getElementById('modal-custom').classList.add('hidden');
      document.getElementById('modal-custom').classList.remove('flex');
    }

    function buildConfiguredPizzaPayload() {
      const baseProdPrice = parseFloat(currentCustomProd.price) || 0;
      const optionExtra = computeCustomOptionExtra();
      const unitPrice = Math.round((baseProdPrice + optionExtra) * 100) / 100;
      const size = customState.size?.name || PIZZA_FORMATS[0].name;
      const crust = customState.crust?.name || PIZZA_CRUSTS[0].name;
      const base = customState.base?.name || PIZZA_BASES[0].name;
      const removals = [...customState.removals];
      const extras = [...customState.extras.map(e => e.name), ...customState.extraSauces.map(s => s.name)];
      const note = (customState.note || '').trim();
      const rowKey = `${currentCustomProd.id}|${size}|${crust}|${base}|${removals.join(',')}|${extras.join(',')}|${note}`;

      return {
        rowId: rowKey,
        productId: currentCustomProd.id,
        name: currentCustomProd.name,
        size, crust, base, removals, extras, toppings: extras, note,
        includedSauce: '', skip_oven: false, categoryType: 'pizza',
        baseUnitPrice: baseProdPrice, optionExtra, price: unitPrice, qty: 1
      };
    }

    function confirmCustomization() {
      for (let s = getStepFlowStart(); s <= 2; s++) {
        if (!validateCustomStep(s, false)) {
          customStep = s;
          renderCustomStepModal();
          validateCustomStep(s, true);
          return;
        }
      }
      const configured = buildConfiguredPizzaPayload();
      if (customModalCallback) {
        const cb = customModalCallback;
        closeCustomModal();
        cb(configured);
        return;
      }

      if (customState.inMenuSolo) {
        const soloProd = findCatalogProductByName('Menu Solo');
        const targetPrice = soloProd ? (parseFloat(soloProd.price) || 18.90) : 18.90;
        const drinkProd = catalog.find(p => p.id === customState.soloDrinkId) || getSoloFormulaDrinks()[0];
        const dessertProd = catalog.find(p => p.id === customState.soloDessertId) || catalog.find(p => getProductRole(p) === 'dessert' && p.stock_status !== 'outofstock');

        const groupId = `bundle-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const bundleName = 'Menu Solo';
        const slotIds = [];

        const pzRowId = `${groupId}-pz-0`;
        slotIds.push(pzRowId);
        cart.push({ ...configured, rowId: pzRowId, qty: 1, bundleGroupId: groupId, bundleName });

        if (drinkProd) {
          const drRowId = `${groupId}-dr-1`;
          const dp = parseFloat(drinkProd.price) || 0;
          slotIds.push(drRowId);
          cart.push({
            rowId: drRowId, productId: drinkProd.id, name: drinkProd.name,
            size: '', crust: '', base: '', removals: [], extras: [], toppings: [], note: '', includedSauce: '',
            skip_oven: true, categoryType: 'drink', baseUnitPrice: dp, price: dp, qty: 1,
            bundleGroupId: groupId, bundleName
          });
        }

        if (dessertProd) {
          const dsRowId = `${groupId}-ds-2`;
          const dsp = parseFloat(dessertProd.price) || 0;
          slotIds.push(dsRowId);
          cart.push({
            rowId: dsRowId, productId: dessertProd.id, name: dessertProd.name,
            size: '', crust: '', base: '', removals: [], extras: [], toppings: [], note: '', includedSauce: '',
            skip_oven: isSkipOvenProduct(dessertProd), categoryType: 'dessert', baseUnitPrice: dsp, price: dsp, qty: 1,
            bundleGroupId: groupId, bundleName
          });
        }

        cartBundles[groupId] = { name: bundleName, targetPrice, slots: slotIds };
        closeCustomModal();
        renderCart();
        showToast('MENU SOLO AJOUTÉ');
        return;
      }

      const existing = cart.find(x => x.rowId === configured.rowId && !x.bundleGroupId);
      if (existing) existing.qty += 1;
      else cart.push(configured);
      closeCustomModal();
      renderCart();
      showToast(`${configured.name} AJOUTÉE`);
    }

    // MODALE ENTRÉES / SIDES (1 À 2 SAUCES INCLUSES GRATUITES)
    function openSideModal(id) {
      currentSideProd = catalog.find(p => p.id === id);
      if (!currentSideProd || currentSideProd.stock_status === 'outofstock') return;
      sideState = { includedSauces: [SIDE_INCLUDED_SAUCES[0]], extraSauces: [] };
      document.getElementById('side-prod-name').innerText = currentSideProd.name;
      renderSideModalOptions();
      document.getElementById('modal-side').classList.replace('hidden', 'flex');
    }

    function closeSideModal() {
      document.getElementById('modal-side').classList.replace('flex', 'hidden');
    }

    function renderSideModalOptions() {
      const basePrice = parseFloat(currentSideProd?.price || 0) || 0;
      const extraSum = sideState.extraSauces.reduce((s, x) => s + (parseFloat(x.price) || 0), 0);
      const total = Math.round((basePrice + extraSum) * 100) / 100;
      document.getElementById('side-live-price').innerText = `${total.toFixed(2)} EUR`;
      const cntEl = document.getElementById('side-inc-count');
      if (cntEl) cntEl.innerText = String(sideState.includedSauces.length);

      document.getElementById('side-included-sauce-container').innerHTML = SIDE_INCLUDED_SAUCES.map(sauce => {
        const active = sideState.includedSauces.includes(sauce);
        return `
          <button type="button" data-kiosk-act="pick-side-sauce" data-val="${escapeHtml(sauce)}" class="btn-press-flat p-3.5 rounded-xl text-left font-bold text-xs ${active ? 'bg-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#F7F7F8] hover:bg-[#ECECEF] text-[#1A1A1A]'}">
            ${active ? SVG_CHECK : ''}${escapeHtml(sauce)} <span class="block text-[10px] opacity-75 mt-0.5">${active ? 'Incluse (0,00 €)' : 'Gratuite (max 2)'}</span>
          </button>
        `;
      }).join('');

      const extraList = getAvailableExtraSauces();
      document.getElementById('side-extra-sauces-container').innerHTML = extraList.map(ex => {
        const active = sideState.extraSauces.some(s => s.name === ex.name);
        return `
          <button type="button" data-kiosk-act="toggle-side-ex-sauce" data-name="${escapeHtml(ex.name)}" data-price="${ex.price}" class="btn-press-flat flex items-center justify-between p-3.5 rounded-xl text-xs font-bold ${active ? 'bg-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#F7F7F8] hover:bg-[#ECECEF] text-[#1A1A1A]'}">
            <span>${active ? SVG_CHECK : '+ '}${escapeHtml(ex.name)}</span>
            <span class="${active ? 'text-[#FCD34D]' : 'text-[#D62828]'} font-extrabold">+${ex.price.toFixed(2)} €</span>
          </button>
        `;
      }).join('');
    }

    function pickSideIncludedSauce(sauce) {
      const idx = sideState.includedSauces.indexOf(sauce);
      if (idx >= 0) {
        sideState.includedSauces.splice(idx, 1);
      } else {
        if (sideState.includedSauces.length >= 2) sideState.includedSauces.shift();
        sideState.includedSauces.push(sauce);
      }
      clearInlineError('side-group-sauce');
      renderSideModalOptions();
    }
    function toggleSideExtraSauce(name, price) {
      const idx = sideState.extraSauces.findIndex(s => s.name === name);
      if (idx >= 0) sideState.extraSauces.splice(idx, 1);
      else sideState.extraSauces.push({ name, price: parseFloat(price) || 0 });
      renderSideModalOptions();
    }

    function confirmSideSelection() {
      if (!currentSideProd) return;
      if (!sideState.includedSauces.length) {
        showInlineError('side-group-sauce', 'CHOIX REQUIS : SÉLECTIONNEZ 1 À 2 SAUCES INCLUSES');
        return;
      }
      const incLabel = sideState.includedSauces.join(' + ');
      const basePrice = parseFloat(currentSideProd.price) || 0;
      const extras = sideState.extraSauces.map(s => s.name);
      const extraSum = sideState.extraSauces.reduce((s, x) => s + x.price, 0);
      const unitPrice = Math.round((basePrice + extraSum) * 100) / 100;
      const rowId = `side-${currentSideProd.id}|${incLabel}|${extras.join(',')}`;

      const existing = cart.find(x => x.rowId === rowId && !x.bundleGroupId);
      if (existing) existing.qty += 1;
      else {
        cart.push({
          rowId, productId: currentSideProd.id, name: currentSideProd.name,
          size: '', crust: '', base: '', removals: [], extras, toppings: extras, note: '',
          includedSauce: incLabel, skip_oven: false, categoryType: 'side',
          baseUnitPrice: basePrice, price: unitPrice, qty: 1
        });
      }
      closeSideModal();
      renderCart();
      showToast(`${currentSideProd.name} AJOUTÉ`);
    }

    // MODALE PANUOZZO
    function openPanuozzoModal(id, opts = null) {
      currentPanProd = catalog.find(p => p.id === id);
      if (!currentPanProd || currentPanProd.stock_status === 'outofstock') return;
      panModalCallback = opts?.callback || null;
      const init = opts?.initialConfig;
      panState = {
        sauce: init?.includedSauce || PANUOZZO_SAUCES[0],
        removals: Array.isArray(init?.removals) ? [...init.removals] : [],
        extras: Array.isArray(init?.extras)
          ? init.extras.map(n => PANUOZZO_EXTRAS.find(x => x.name === n)).filter(Boolean)
          : []
      };
      document.getElementById('pan-prod-name').innerText = currentPanProd.name;
      document.getElementById('pan-note-input').value = init?.note || '';
      clearInlineError('pan-group-sauce');
      renderPanuozzoModalOptions();
      document.getElementById('modal-panuozzo').classList.replace('hidden', 'flex');
    }

    function closePanuozzoModal() {
      panModalCallback = null;
      document.getElementById('modal-panuozzo').classList.replace('flex', 'hidden');
    }

    function renderPanuozzoModalOptions() {
      const basePrice = parseFloat(currentPanProd?.price || 0) || 0;
      const extraSum = panState.extras.reduce((s, x) => s + x.price, 0);
      const total = panModalCallback ? extraSum : (basePrice + extraSum);
      document.getElementById('pan-live-price').innerText = panModalCallback
        ? (extraSum > 0 ? `+${extraSum.toFixed(2)} EUR` : 'INCLUS')
        : `${total.toFixed(2)} EUR`;

      document.getElementById('pan-sauce-container').innerHTML = PANUOZZO_SAUCES.map(sc => {
        const active = panState.sauce === sc;
        return `<button type="button" data-kiosk-act="pan-sauce" data-val="${escapeHtml(sc)}" class="btn-press-flat p-3 rounded-xl text-left text-xs font-bold ${active ? 'bg-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#F7F7F8] hover:bg-[#ECECEF] text-[#1A1A1A]'}">${active ? SVG_CHECK : ''}${escapeHtml(sc)}</button>`;
      }).join('');

      document.getElementById('pan-removals-container').innerHTML = PANUOZZO_REMOVALS.map(rem => {
        const active = panState.removals.includes(rem);
        return `<button type="button" data-kiosk-act="pan-removal" data-val="${escapeHtml(rem)}" class="btn-press-flat p-3 rounded-xl text-left text-xs font-bold ${active ? 'bg-[#D62828] text-[#FFFFFF]' : 'bg-[#F7F7F8] hover:bg-[#ECECEF] text-[#1A1A1A]'}">${escapeHtml(rem)}</button>`;
      }).join('');

      document.getElementById('pan-extras-container').innerHTML = PANUOZZO_EXTRAS.map(ex => {
        const active = panState.extras.some(x => x.name === ex.name);
        return `<button type="button" data-kiosk-act="pan-extra" data-name="${escapeHtml(ex.name)}" data-price="${ex.price}" class="btn-press-flat flex justify-between items-center p-3 rounded-xl text-xs font-bold ${active ? 'bg-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#F7F7F8] hover:bg-[#ECECEF] text-[#1A1A1A]'}"><span>${active ? SVG_CHECK : '+ '}${escapeHtml(ex.name)}</span><span class="${active ? 'text-[#FCD34D]' : 'text-[#D62828]'}">+${ex.price.toFixed(2)} €</span></button>`;
      }).join('');
    }

    function togglePanRemoval(rem) {
      const i = panState.removals.indexOf(rem);
      if (i >= 0) panState.removals.splice(i, 1); else panState.removals.push(rem);
      renderPanuozzoModalOptions();
    }
    function togglePanExtra(name, price) {
      const i = panState.extras.findIndex(x => x.name === name);
      if (i >= 0) panState.extras.splice(i, 1); else panState.extras.push({ name, price });
      renderPanuozzoModalOptions();
    }

    function confirmPanuozzoSelection() {
      if (!currentPanProd) return;
      if (!panState.sauce) {
        showInlineError('pan-group-sauce', 'CHOIX REQUIS : SÉLECTIONNEZ UNE SAUCE POUR LE PANUOZZO');
        return;
      }
      const baseUnitPrice = parseFloat(currentPanProd.price) || 0;
      const optionExtra = Math.round(panState.extras.reduce((s, x) => s + x.price, 0) * 100) / 100;
      const extras = panState.extras.map(x => x.name);
      const removals = [...panState.removals];
      const note = document.getElementById('pan-note-input').value.trim();
      const rowId = `pan-${currentPanProd.id}|${panState.sauce}|${removals.join(',')}|${extras.join(',')}|${note}`;
      const configured = {
        rowId, productId: currentPanProd.id, name: currentPanProd.name,
        size: 'Panuozzo Four', crust: '', base: '', removals, extras, toppings: extras, note,
        includedSauce: panState.sauce, skip_oven: false, categoryType: 'pizza',
        baseUnitPrice, optionExtra, price: Math.round((baseUnitPrice + optionExtra) * 100) / 100, qty: 1
      };
      if (panModalCallback) {
        const cb = panModalCallback;
        closePanuozzoModal();
        cb(configured);
        return;
      }
      const ex = cart.find(x => x.rowId === rowId && !x.bundleGroupId);
      if (ex) ex.qty += 1; else cart.push(configured);
      closePanuozzoModal();
      renderCart();
      showToast(`${currentPanProd.name} AJOUTÉ`);
    }

    // MODALE MILKSHAKE
    function openMilkshakeModal(id) {
      currentMsProd = catalog.find(p => p.id === id);
      if (!currentMsProd || currentMsProd.stock_status === 'outofstock') return;
      msState = { flavor: MILKSHAKE_FLAVORS[0], chantilly: 'Avec Chantilly' };
      document.getElementById('ms-prod-name').innerText = currentMsProd.name;
      document.getElementById('ms-live-price').innerText = `${(parseFloat(currentMsProd.price) || 5.5).toFixed(2)} EUR`;
      clearInlineError('ms-group-flavor');
      renderMilkshakeModalOptions();
      document.getElementById('modal-milkshake').classList.replace('hidden', 'flex');
    }

    function closeMilkshakeModal() {
      document.getElementById('modal-milkshake').classList.replace('flex', 'hidden');
    }

    function renderMilkshakeModalOptions() {
      document.getElementById('ms-flavor-container').innerHTML = MILKSHAKE_FLAVORS.map(fl => {
        const active = msState.flavor === fl;
        return `<button type="button" data-kiosk-act="ms-flavor" data-val="${escapeHtml(fl)}" class="btn-press-flat p-3 rounded-xl text-xs font-bold ${active ? 'bg-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#F7F7F8] hover:bg-[#ECECEF] text-[#1A1A1A]'}">${active ? SVG_CHECK : ''}${fl}</button>`;
      }).join('');

      document.getElementById('ms-chantilly-container').innerHTML = ['Avec Chantilly', 'Sans Chantilly'].map(ch => {
        const active = msState.chantilly === ch;
        return `<button type="button" data-kiosk-act="ms-chantilly" data-val="${escapeHtml(ch)}" class="btn-press-flat p-3 rounded-xl text-xs font-bold ${active ? 'bg-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#F7F7F8] hover:bg-[#ECECEF] text-[#1A1A1A]'}">${active ? SVG_CHECK : ''}${ch}</button>`;
      }).join('');
    }

    function confirmMilkshakeSelection() {
      if (!currentMsProd) return;
      if (!msState.flavor) {
        showInlineError('ms-group-flavor', 'CHOIX REQUIS : SÉLECTIONNEZ UN PARFUM');
        return;
      }
      const p = parseFloat(currentMsProd.price) || 5.50;
      const extras = ['Parfum ' + msState.flavor, msState.chantilly];
      const rowId = `ms-${currentMsProd.id}|${msState.flavor}|${msState.chantilly}`;
      const existing = cart.find(x => x.rowId === rowId && !x.bundleGroupId);
      if (existing) existing.qty += 1;
      else {
        cart.push({
          rowId, productId: currentMsProd.id, name: currentMsProd.name,
          size: '', crust: '', base: '', removals: [], extras, toppings: extras, note: '',
          includedSauce: '', skip_oven: true, categoryType: 'dessert',
          baseUnitPrice: p, price: p, qty: 1
        });
      }
      closeMilkshakeModal();
      renderCart();
      showToast(`${currentMsProd.name} (${msState.flavor}) AJOUTÉ`);
    }

    // ASSISTANT GUIDÉ FORMULES (MENUS & BOX : FILTRAGE STRICT PIZZA VS BURGER)
    function detectFormulaSpec(prod) {
      const keyName = normText(prod?.name);
      const rawPrice = parseFloat(prod?.price);
      if (keyName.includes('smash') || keyName.includes('burger')) {
        return {
          key: 'smash', name: prod?.name || 'Menu Solo Smash + Frites + Boisson', targetPrice: rawPrice || 13.90,
          pizzaCount: 1, dishFilter: 'burger', allowBurger: true, allowPanuozzo: false, sideCount: 1, fixedSides: false, drinkCount: 1, drinkMode: 'individual', dessertCount: 0, fixedCookie: false,
          subtitle: '1 BURGER SMASH AU CHOIX + 1 ACCOMPAGNEMENT FRITES + 1 BOISSON 33CL',
          steps: ['1. BURGER SMASH', '2. FRITES & BOISSON', '3. RÉCAPITULATIF']
        };
      }
      if (keyName.includes('famille')) {
        return {
          key: 'famille', name: prod?.name || 'Menu Famille 3 Pizzas + Boisson 1.25L', targetPrice: rawPrice || 38.90,
          pizzaCount: 3, dishFilter: 'pizza', allowBurger: false, allowPanuozzo: false, sideCount: 0, fixedSides: false, drinkCount: 1, drinkMode: 'sharing', dessertCount: 0, fixedCookie: false,
          subtitle: '3 PIZZAS TAILLE M (31CM) AU CHOIX + 1 BOISSON FRAÎCHE',
          steps: ['1. VOS 3 PIZZAS', '2. BOISSON FRAÎCHE', '3. RÉCAPITULATIF']
        };
      }
      if (keyName.includes('duo')) {
        return {
          key: 'duo', name: prod?.name || 'Menu Duo Pizzas + 2 Boissons', targetPrice: rawPrice || 26.90,
          pizzaCount: 2, dishFilter: 'pizza', allowBurger: false, allowPanuozzo: false, sideCount: 0, fixedSides: false, drinkCount: 2, drinkMode: 'individual', dessertCount: 0, fixedCookie: false,
          subtitle: '2 PIZZAS TAILLE M (31CM) AU CHOIX + 2 BOISSONS 33CL',
          steps: ['1. VOS 2 PIZZAS', '2. VOS 2 BOISSONS', '3. RÉCAPITULATIF']
        };
      }
      return {
        key: 'pizza_solo', name: prod?.name || 'Menu Pizza M + Boisson', targetPrice: rawPrice || 13.50,
        pizzaCount: 1, dishFilter: 'pizza', allowBurger: false, allowPanuozzo: false, sideCount: 0, fixedSides: false, drinkCount: 1, drinkMode: 'individual', dessertCount: 0, fixedCookie: false,
        subtitle: '1 PIZZA TAILLE M (31CM) AU CHOIX + 1 BOISSON 33CL',
        steps: ['1. VOTRE PIZZA M', '2. BOISSON 33CL', '3. RÉCAPITULATIF']
      };
    }

    function getFormulaDrinks(mode) {
      const allDrinks = catalog.filter(p => getProductRole(p) === 'drink' && p.stock_status !== 'outofstock');
      const isLarge = (p) => /1[.,]25\s*l|\b1\s*l\b/i.test(p.name || '');
      if (mode === 'sharing') {
        const big = allDrinks.filter(isLarge);
        return big.length ? big : allDrinks;
      }
      const small = allDrinks.filter(p => !isLarge(p));
      return small.length ? small : allDrinks;
    }

    function openMenuSoloBuilder(preconfiguredPizza = null) {
      const soloProd = findCatalogProductByName('Menu Solo') || { id: 0, name: 'Menu Solo', price: '15.90' };
      openFormulaWizard(soloProd, preconfiguredPizza && typeof preconfiguredPizza === 'object' ? preconfiguredPizza : null);
    }

    function openFormulaWizard(prod, preconfiguredPizza = null) {
      const spec = detectFormulaSpec(prod);
      const availPizzas = catalog.filter(p => {
        const r = getProductRole(p);
        if (p.stock_status === 'outofstock') return false;
        if (spec.dishFilter === 'burger') return r === 'burger';
        return r === 'pizza';
      });
      const availSides = catalog.filter(p => (getProductRole(p) === 'direct_side' || getProductRole(p) === 'side') && p.stock_status !== 'outofstock' && normText(p.name).includes('frite'));
      const availDrinks = getFormulaDrinks(spec.drinkMode);
      const availDesserts = spec.fixedCookie
        ? catalog.filter(p => normText(p.name).includes('cookie') && p.stock_status !== 'outofstock')
        : catalog.filter(p => getProductRole(p) === 'dessert' && p.stock_status !== 'outofstock');

      const buildDefaultConfiguredDish = (p) => {
        if (!p) return null;
        const r = getProductRole(p);
        const bp = parseFloat(p.price) || 0;
        const isWhite = normText(`${p.name} ${stripHtml(p.short_description)}`).includes('creme') || normText(p.name).includes('truffe') || normText(p.name).includes('chev');
        return {
          rowId: `def-${p.id}`,
          productId: p.id,
          name: p.name,
          size: r === 'pizza' ? PIZZA_FORMATS[0].name : '',
          crust: r === 'pizza' ? PIZZA_CRUSTS[0].name : '',
          base: r === 'pizza' ? (isWhite ? PIZZA_BASES[1].name : PIZZA_BASES[0].name) : '',
          cooking: r === 'burger' && kwizHasBeef(p) ? 'À point' : '',
          menuTier: '',
          menuSide: '',
          menuDrink: '',
          includedSauce: '',
          flavor: '',
          chantilly: '',
          removals: [],
          extras: [],
          toppings: [],
          note: '',
          skip_oven: false,
          categoryType: r,
          baseUnitPrice: bp,
          optionExtra: 0,
          price: bp,
          qty: 1
        };
      };

      const pizzas = [];
      for (let i = 0; i < spec.pizzaCount; i++) {
        const defDish = availPizzas[i % Math.max(1, availPizzas.length)];
        pizzas.push(i === 0 && preconfiguredPizza ? preconfiguredPizza : buildDefaultConfiguredDish(defDish));
      }

      const sides = [];
      for (let i = 0; i < spec.sideCount; i++) {
        sides.push(availSides[0] ? { product: availSides[0], includedSauce: 'Ketchup' } : null);
      }

      const drinks = [];
      for (let i = 0; i < spec.drinkCount; i++) {
        drinks.push(availDrinks[i % Math.max(1, availDrinks.length)] || null);
      }

      const desserts = [];
      for (let i = 0; i < spec.dessertCount; i++) desserts.push(availDesserts[0] || null);

      formulaState = {
        spec,
        step: (preconfiguredPizza && spec.key === 'solo') ? 1 : 0,
        activePizzaSlot: 0, activeSideSlot: 0, activeDrinkSlot: 0,
        pizzas, sides, drinks, desserts,
        availPizzas, availSides, availDrinks,
        availDesserts: availDesserts.length ? availDesserts : catalog.filter(p => getProductRole(p) === 'dessert' && p.stock_status !== 'outofstock')
      };

      document.getElementById('formula-title').innerText = spec.name.toUpperCase();
      document.getElementById('formula-subtitle').innerText = spec.subtitle;
      renderFormulaWizard();
      document.getElementById('modal-formula').classList.replace('hidden', 'flex');
    }

    function closeFormulaModal() {
      formulaState = null;
      document.getElementById('modal-formula').classList.replace('flex', 'hidden');
    }

    function computeFormulaWizardTotal() {
      if (!formulaState) return 0;
      const pizzaExtras = formulaState.pizzas.reduce((sum, pz) => sum + (pz?.optionExtra || 0), 0);
      return Math.round((formulaState.spec.targetPrice + pizzaExtras) * 100) / 100;
    }

    function selectFormulaPizzaSlot(slotIdx) {
      if (!formulaState) return;
      formulaState.activePizzaSlot = slotIdx;
      const existing = formulaState.pizzas[slotIdx];
      if (existing) configurePizzaForFormulaSlot(slotIdx, existing.productId);
      else renderFormulaWizard();
    }

    function configurePizzaForFormulaSlot(slotIdx, pizzaId) {
      if (!formulaState) return;
      formulaState.activePizzaSlot = slotIdx;
      const existing = formulaState.pizzas[slotIdx];
      const initCfg = (existing && existing.productId === pizzaId) ? existing : null;
      const picked = catalog.find(p => p.id === pizzaId);
      if (!picked) return;
      const cb = (configured) => {
        if (!formulaState) return;
        formulaState.pizzas[slotIdx] = configured;
        const nextEmpty = formulaState.pizzas.findIndex(p => !p);
        if (nextEmpty >= 0) formulaState.activePizzaSlot = nextEmpty;
        renderFormulaWizard();
      };
      openKioskWiz(picked, null, { initialConfig: initCfg, callback: cb });
    }

    function pickFormulaSide(sideId) {
      if (!formulaState) return;
      const prod = formulaState.availSides.find(s => s.id === sideId);
      if (!prod) return;
      const slot = formulaState.activeSideSlot || 0;
      const prevSauce = formulaState.sides[slot]?.includedSauce || SIDE_INCLUDED_SAUCES[0];
      formulaState.sides[slot] = { product: prod, includedSauce: prevSauce };
      if (formulaState.sides.length > 1 && slot + 1 < formulaState.sides.length) formulaState.activeSideSlot = slot + 1;
      renderFormulaWizard();
    }

    function pickFormulaSideSauce(sauce) {
      if (!formulaState) return;
      const slot = formulaState.activeSideSlot || 0;
      if (formulaState.sides[slot]) { formulaState.sides[slot].includedSauce = sauce; renderFormulaWizard(); }
    }

    function setFormulaSideSlot(idx) { if (formulaState) { formulaState.activeSideSlot = idx; renderFormulaWizard(); } }

    function pickFormulaDrink(drinkId) {
      if (!formulaState) return;
      const prod = formulaState.availDrinks.find(d => d.id === drinkId);
      if (!prod) return;
      const slot = formulaState.activeDrinkSlot || 0;
      formulaState.drinks[slot] = prod;
      if (formulaState.drinks.length > 1 && slot + 1 < formulaState.drinks.length) formulaState.activeDrinkSlot = slot + 1;
      renderFormulaWizard();
    }

    function setFormulaDrinkSlot(idx) { if (formulaState) { formulaState.activeDrinkSlot = idx; renderFormulaWizard(); } }

    function pickFormulaDessert(dessertId) {
      if (!formulaState) return;
      const prod = formulaState.availDesserts.find(ds => ds.id === dessertId);
      if (!prod) return;
      formulaState.desserts[0] = prod;
      renderFormulaWizard();
    }

    function formatConfiguredPizzaSummary(pz) {
      if (!pz) return 'Non sélectionnée';
      const parts = [pz.size, pz.crust, pz.base].filter(Boolean);
      if (pz.removals?.length) parts.push(pz.removals.join(', '));
      if (pz.extras?.length) parts.push('+ ' + pz.extras.join(', '));
      if (pz.note) parts.push('NOTE: ' + pz.note);
      return parts.join(' / ');
    }

    function renderFormulaWizard() {
      if (!formulaState) return;
      const { spec, step } = formulaState;
      document.getElementById('formula-live-price').innerText = `${computeFormulaWizardTotal().toFixed(2)} EUR`;

      document.getElementById('formula-stepper').innerHTML = spec.steps.map((label, idx) => {
        const isCur = idx === step;
        const isDone = idx < step;
        return `
          <button type="button" data-kiosk-act="jump-formula" data-idx="${idx}" class="p-2.5 rounded-xl text-xs font-bold transition ${isCur ? 'bg-[#D62828] text-[#FFFFFF] shadow-sm' : (isDone ? 'bg-[#FEF2F2] text-[#D62828]' : 'bg-[#FFFFFF] text-[#334155]')}">
            ${label}
          </button>
        `;
      }).join('');

      const content = document.getElementById('formula-step-content');

      if (step === 0) {
        const slotNoun = spec.dishFilter === 'burger' ? 'Burger' : 'Pizza';
        const slotsHtml = formulaState.pizzas.map((pz, idx) => {
          const isCur = idx === formulaState.activePizzaSlot;
          return `
            <div data-kiosk-act="formula-pizza-slot" data-idx="${idx}" class="p-3.5 rounded-2xl cursor-pointer transition shadow-sm ${isCur ? 'bg-[#FEF2F2] border-2 border-[#D62828] text-[#1A1A1A]' : 'bg-[#FFFFFF] text-[#1A1A1A]'}">
              <div class="flex justify-between items-center text-xs font-bold">
                <span class="text-[#334155]">${slotNoun} ${idx + 1}/${spec.pizzaCount}</span>
                <span class="${pz ? 'text-[#16A34A]' : 'text-[#D62828]'}">${pz ? 'OK' : 'À choisir'}</span>
              </div>
              <p class="font-display text-sm font-extrabold mt-1">${pz ? escapeHtml(pz.name) : 'Sélectionnez ci-dessous'}</p>
              ${pz ? `<p class="text-[11px] text-[#334155] mt-0.5">${escapeHtml(formatConfiguredPizzaSummary(pz))}</p>` : ''}
            </div>
          `;
        }).join('');

        const pizzasGridHtml = formulaState.availPizzas.map(p => {
          const isChosenHere = formulaState.pizzas[formulaState.activePizzaSlot]?.productId === p.id;
          return `
            <button type="button" data-kiosk-act="formula-cfg-pizza" data-slot="${formulaState.activePizzaSlot}" data-pid="${p.id}" class="btn-press-flat p-3.5 rounded-xl text-left shadow-sm ${isChosenHere ? 'bg-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#FFFFFF] hover:bg-[#ECECEF] text-[#1A1A1A]'}">
              <p class="font-bold text-xs">${escapeHtml(p.name)}</p>
              <p class="text-[11px] mt-1 ${isChosenHere ? 'text-[#FCD34D]' : 'text-[#D62828]'} font-bold">${isChosenHere ? '✓ Sélectionné (toucher pour personnaliser)' : 'Choisir & personnaliser'}</p>
            </button>
          `;
        }).join('');

        content.innerHTML = `
          <div id="formula-group-pizzas">
            <div class="grid grid-cols-1 sm:grid-cols-${Math.min(3, spec.pizzaCount)} gap-2.5 mb-4">${slotsHtml}</div>
            <p class="text-xs font-bold text-[#1A1A1A] mb-2">Choisissez ${spec.dishFilter === 'burger' ? 'le Burger Smash' : 'la Pizza'} ${formulaState.activePizzaSlot + 1} <span class="text-[#D62828]">*</span> :</p>
            <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">${pizzasGridHtml}</div>
          </div>
        `;
      } else if (step === 1) {
        let html = '';
        if (spec.sideCount > 0) {
          const sideSlotsHtml = formulaState.sides.map((sd, idx) => `
            <button type="button" data-kiosk-act="formula-side-slot" data-idx="${idx}" class="p-3 rounded-xl text-left shadow-sm ${idx === formulaState.activeSideSlot ? 'bg-[#FEF2F2] border-2 border-[#D62828] text-[#1A1A1A]' : 'bg-[#FFFFFF] text-[#1A1A1A]'}">
              <span class="text-[11px] font-bold text-[#334155] block">Entrée ${idx + 1}/${spec.sideCount}</span>
              <span class="font-bold text-xs block mt-0.5">${sd?.product ? escapeHtml(sd.product.name) : 'À choisir'}</span>
              ${sd?.includedSauce ? `<span class="text-[11px] text-[#334155] font-semibold">Sauce : ${escapeHtml(sd.includedSauce)}</span>` : ''}
            </button>
          `).join('');

          const activeSide = formulaState.sides[formulaState.activeSideSlot];
          html += `
            <div id="formula-group-sides" class="mb-5">
              <h4 class="font-display text-base font-extrabold text-[#1A1A1A] mb-2">Entrées à partager (${spec.sideCount}) <span class="text-[#D62828]">*</span></h4>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-2">${sideSlotsHtml}</div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-2.5">
                ${formulaState.availSides.map(s => {
                  const active = activeSide?.product?.id === s.id;
                  return `<button type="button" data-kiosk-act="formula-pick-side" data-id="${s.id}" class="btn-press-flat p-3 rounded-xl text-left text-xs font-bold shadow-sm ${active ? 'bg-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#1A1A1A]'}">${active ? SVG_CHECK : ''}${escapeHtml(s.name)}</button>`;
                }).join('')}
              </div>
              <div class="flex flex-wrap gap-1.5">
                ${SIDE_INCLUDED_SAUCES.map(sc => `<button type="button" data-kiosk-act="formula-side-sauce" data-val="${escapeHtml(sc)}" class="btn-press-flat px-3 py-1.5 rounded-full text-[11px] font-bold ${activeSide?.includedSauce === sc ? 'bg-[#D62828] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#334155] shadow-sm'}">Sauce : ${sc}</button>`).join('')}
              </div>
            </div>
          `;
        }

        const drinkSlotsHtml = spec.drinkCount > 1
          ? `<div class="grid grid-cols-2 gap-2 mb-2">${formulaState.drinks.map((dr, idx) => `
              <button type="button" data-kiosk-act="formula-drink-slot" data-idx="${idx}" class="p-2.5 rounded-xl text-left shadow-sm ${idx === formulaState.activeDrinkSlot ? 'bg-[#FEF2F2] border-2 border-[#D62828] text-[#1A1A1A]' : 'bg-[#FFFFFF] text-[#1A1A1A]'}">
                <span class="text-[11px] font-bold text-[#334155] block">Boisson ${idx + 1}/${spec.drinkCount}</span>
                <span class="font-bold text-xs">${dr ? escapeHtml(dr.name) : 'À choisir'}</span>
              </button>
            `).join('')}</div>`
          : '';

        html += `
          <div id="formula-group-drinks">
            <h4 class="font-display text-base font-extrabold text-[#1A1A1A] mb-2">${spec.drinkMode === 'sharing' ? 'Boisson à partager (1.25L / 1L)' : `Boisson${spec.drinkCount > 1 ? 's' : ''} fraîche${spec.drinkCount > 1 ? 's' : ''} (${spec.drinkCount})`} <span class="text-[#D62828]">*</span></h4>
            ${drinkSlotsHtml}
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
              ${formulaState.availDrinks.map(d => {
                const active = formulaState.drinks[formulaState.activeDrinkSlot]?.id === d.id;
                return `
                  <button type="button" data-kiosk-act="formula-pick-drink" data-id="${d.id}" class="btn-press-flat p-3.5 rounded-xl text-left shadow-sm ${active ? 'bg-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#1A1A1A]'}">
                    <p class="font-bold text-xs flex items-center">${active ? SVG_CHECK : ''}${escapeHtml(d.name)}</p>
                    <p class="text-[11px] opacity-75 mt-0.5">Incluse dans la formule</p>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        `;
        content.innerHTML = html;
      } else {
        if (spec.dessertCount > 0) {
          content.innerHTML = `
            <div id="formula-group-desserts" class="mb-4">
              <h4 class="font-display text-base font-extrabold text-[#1A1A1A] mb-2">Votre dessert au choix <span class="text-[#D62828]">*</span></h4>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                ${formulaState.availDesserts.map(ds => {
                  const active = formulaState.desserts[0]?.id === ds.id;
                  return `
                    <button type="button" data-kiosk-act="formula-pick-dessert" data-id="${ds.id}" class="btn-press-flat p-3.5 rounded-xl text-left shadow-sm ${active ? 'bg-[#1A1A1A] text-[#FFFFFF]' : 'bg-[#FFFFFF] text-[#1A1A1A]'}">
                      <p class="font-bold text-xs flex items-center">${active ? SVG_CHECK : ''}${escapeHtml(ds.name)}</p>
                      <p class="text-[11px] opacity-75 mt-0.5">${isSkipOvenProduct(ds) ? 'Comptoir frais' : 'Cuisson four'}</p>
                    </button>
                  `;
                }).join('')}
              </div>
            </div>
            ${renderFormulaRecapBox()}
          `;
        } else {
          content.innerHTML = renderFormulaRecapBox();
        }
      }

      document.getElementById('formula-prev-btn').style.visibility = step === 0 ? 'hidden' : 'visible';
      const nextBtn = document.getElementById('formula-next-btn');
      if (step === spec.steps.length - 1) {
        nextBtn.innerText = `Valider la formule (${computeFormulaWizardTotal().toFixed(2)} €)`;
        nextBtn.className = 'btn-press flex-1 py-3.5 bg-[#D62828] hover:bg-[#B91C1C] text-[#FFFFFF] font-display text-base sm:text-lg font-bold rounded-xl';
      } else {
        nextBtn.innerText = 'Suivant';
        nextBtn.className = 'btn-press flex-1 py-3.5 bg-[#D62828] hover:bg-[#B91C1C] text-[#FFFFFF] font-display text-base sm:text-lg font-bold rounded-xl';
      }
    }

    function computeFormulaSavings() {
      if (!formulaState) return 0;
      const n = normText(formulaState.spec?.name);
      if (n.includes('famille')) return 4.50;
      if (n.includes('duo')) return 3.90;
      if (n.includes('smash') || n.includes('solo')) return 3.50;
      return 2.50;
    }

    function renderFormulaRecapBox() {
      if (!formulaState) return '';
      const lines = [];
      formulaState.pizzas.forEach((p, idx) => {
        lines.push(`<li class="text-xs font-semibold border-b border-[#ECECEF] pb-2">Pizza ${idx + 1} : <strong>${p ? escapeHtml(p.name) : '<span class="text-[#D62828]">Non choisie</span>'}</strong>${p ? `<span class="block text-[11px] text-[#334155] mt-0.5">${escapeHtml(formatConfiguredPizzaSummary(p))}</span>` : ''}</li>`);
      });
      formulaState.sides.forEach((s, idx) => {
        lines.push(`<li class="text-xs font-semibold border-b border-[#ECECEF] pb-2">Entrée ${idx + 1} : <strong>${s?.product ? escapeHtml(s.product.name) : '-'}</strong> <span class="text-[#334155]">(Sauce : ${escapeHtml(s?.includedSauce || '')})</span></li>`);
      });
      formulaState.drinks.forEach((d, idx) => {
        lines.push(`<li class="text-xs font-semibold border-b border-[#ECECEF] pb-2">Boisson ${idx + 1} : <strong>${d ? escapeHtml(d.name) : '-'}</strong></li>`);
      });
      formulaState.desserts.forEach((ds) => {
        lines.push(`<li class="text-xs font-semibold pb-1">Dessert : <strong>${ds ? escapeHtml(ds.name) : '-'}</strong></li>`);
      });
      const savings = computeFormulaSavings();
      return `
        <div class="bg-[#FFFFFF] rounded-2xl p-4 shadow-[0_6px_18px_rgba(0,0,0,0.04)]">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-3 pb-2 border-b border-[#ECECEF]">
            <p class="font-display text-base font-extrabold text-[#1A1A1A]">Récapitulatif ${escapeHtml(formulaState.spec.name)}</p>
            ${savings > 0 ? `<span class="bg-[#FEF3C7] text-[#92400E] rounded-full text-xs font-bold px-3 py-0.5">Économie ${savings.toFixed(2)} €</span>` : ''}
          </div>
          <ul class="space-y-2">${lines.join('')}</ul>
        </div>
      `;
    }

    function validateFormulaStep(stepIdx, renderErrors = true) {
      if (!formulaState) return false;
      const { spec } = formulaState;

      if (stepIdx === 0) {
        const missingPizzas = formulaState.pizzas.filter(p => !p).length;
        if (missingPizzas > 0) {
          if (renderErrors) {
            showInlineError(
              'formula-group-pizzas',
              `IL VOUS MANQUE ${missingPizzas} PIZZA${missingPizzas > 1 ? 'S' : ''} POUR COMPLÉTER LA FORMULE`
            );
          }
          return false;
        }
      }

      if (stepIdx === 1) {
        if (spec.sideCount > 0 && formulaState.availSides.length > 0) {
          const missingSides = formulaState.sides.filter(s => !s?.product).length;
          if (missingSides > 0) {
            if (renderErrors) {
              showInlineError(
                'formula-group-sides',
                `IL VOUS MANQUE ${missingSides} ENTRÉE${missingSides > 1 ? 'S' : ''} POUR COMPLÉTER LA FORMULE`
              );
            }
            return false;
          }
        }
        if (spec.drinkCount > 0 && formulaState.availDrinks.length > 0) {
          const missingDrinks = formulaState.drinks.filter(d => !d).length;
          if (missingDrinks > 0) {
            if (renderErrors) {
              showInlineError(
                'formula-group-drinks',
                `IL VOUS MANQUE ${missingDrinks} BOISSON${missingDrinks > 1 ? 'S' : ''} POUR COMPLÉTER LA FORMULE`
              );
            }
            return false;
          }
        }
      }

      if (stepIdx === 2 && spec.dessertCount > 0 && formulaState.availDesserts.length > 0) {
        const missingDesserts = formulaState.desserts.filter(ds => !ds).length;
        if (missingDesserts > 0) {
          if (renderErrors) {
            showInlineError(
              'formula-group-desserts',
              `IL VOUS MANQUE ${missingDesserts} DESSERT${missingDesserts > 1 ? 'S' : ''} POUR COMPLÉTER LA FORMULE`
            );
          }
          return false;
        }
      }

      return true;
    }

    function jumpFormulaStep(targetIdx) {
      if (!formulaState) return;
      if (targetIdx > formulaState.step) {
        for (let s = formulaState.step; s < targetIdx; s++) {
          if (!validateFormulaStep(s, false)) {
            formulaState.step = s;
            renderFormulaWizard();
            validateFormulaStep(s, true);
            return;
          }
        }
      }
      formulaState.step = targetIdx;
      renderFormulaWizard();
    }

    function formulaPrevStep() { if (formulaState && formulaState.step > 0) { formulaState.step -= 1; renderFormulaWizard(); } }

    function formulaNextStep() {
      if (!formulaState) return;
      if (!validateFormulaStep(formulaState.step, true)) return;
      if (formulaState.step < formulaState.spec.steps.length - 1) { formulaState.step += 1; renderFormulaWizard(); return; }
      confirmFormulaWizard();
    }

    function confirmFormulaWizard() {
      if (!formulaState) return;
      for (let s = 0; s < formulaState.spec.steps.length; s++) {
        if (!validateFormulaStep(s, false)) {
          formulaState.step = s;
          renderFormulaWizard();
          validateFormulaStep(s, true);
          return;
        }
      }

      const groupId = `bundle-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const bundleName = formulaState.spec.name;
      const slotIds = [];
      let slotCounter = 0;

      formulaState.pizzas.forEach(pz => {
        const rowId = `${groupId}-pz-${slotCounter++}`;
        slotIds.push(rowId);
        cart.push({ ...pz, rowId, qty: 1, bundleGroupId: groupId, bundleName });
      });

      formulaState.sides.forEach(sd => {
        if (!sd?.product) return;
        const rowId = `${groupId}-sd-${slotCounter++}`;
        const p = parseFloat(sd.product.price) || 0;
        slotIds.push(rowId);
        cart.push({
          rowId, productId: sd.product.id, name: sd.product.name,
          size: '', crust: '', base: '', removals: [], extras: [], toppings: [], note: '',
          includedSauce: sd.includedSauce || SIDE_INCLUDED_SAUCES[0],
          skip_oven: false, categoryType: 'side', baseUnitPrice: p, price: p, qty: 1,
          bundleGroupId: groupId, bundleName
        });
      });

      formulaState.drinks.forEach(dr => {
        if (!dr) return;
        const rowId = `${groupId}-dr-${slotCounter++}`;
        const p = parseFloat(dr.price) || 0;
        slotIds.push(rowId);
        cart.push({
          rowId, productId: dr.id, name: dr.name,
          size: '', crust: '', base: '', removals: [], extras: [], toppings: [], note: '', includedSauce: '',
          skip_oven: true, categoryType: 'drink', baseUnitPrice: p, price: p, qty: 1,
          bundleGroupId: groupId, bundleName
        });
      });

      formulaState.desserts.forEach(ds => {
        if (!ds) return;
        const rowId = `${groupId}-ds-${slotCounter++}`;
        const p = parseFloat(ds.price) || 0;
        slotIds.push(rowId);
        cart.push({
          rowId, productId: ds.id, name: ds.name,
          size: '', crust: '', base: '', removals: [], extras: [], toppings: [], note: '', includedSauce: '',
          skip_oven: isSkipOvenProduct(ds), categoryType: 'dessert', baseUnitPrice: p, price: p, qty: 1,
          bundleGroupId: groupId, bundleName
        });
      });

      cartBundles[groupId] = { name: bundleName, targetPrice: formulaState.spec.targetPrice, slots: slotIds };
      closeFormulaModal();
      renderCart();
      showToast(`${bundleName} AJOUTÉ`);
    }

    // TARIFICATION & PANIER TICKET
    function computeCartPricing() {
      let subtotal = 0, pizzaUnits = 0;
      const drinkPrices = [], dessertPrices = [];
      let hasDrink = false, hasDessert = false, hasSauce = false;
      const rowById = new Map();

      cart.forEach(i => {
        rowById.set(i.rowId, i);
        subtotal += i.price * i.qty;
        const type = i.categoryType || (i.skip_oven ? 'drink' : 'pizza');
        if (type === 'pizza') pizzaUnits += i.qty;
        else if (type === 'drink') {
          hasDrink = true;
          if (!i.bundleGroupId) for (let k = 0; k < i.qty; k++) drinkPrices.push(i.price);
        } else if (type === 'dessert') {
          hasDessert = true;
          if (!i.bundleGroupId) for (let k = 0; k < i.qty; k++) dessertPrices.push(i.price);
        } else if (type === 'sauce') hasSauce = true;
        if (i.includedSauce && normText(i.includedSauce) !== 'sans sauce') hasSauce = true;
        if (Array.isArray(i.extras) && i.extras.some(ex => normText(ex).includes('sauce') || normText(ex).includes('huile') || normText(ex).includes('miel'))) hasSauce = true;
      });

      let bundleDiscount = 0;
      const activeBundleLabels = [];
      Object.values(cartBundles).forEach((spec) => {
        if (!spec.slots?.length) return;
        const counts = spec.slots.map(id => rowById.get(id)?.qty || 0);
        const completeSets = Math.min(...counts);
        if (completeSets > 0) {
          const baseSumOneSet = spec.slots.reduce((s, id) => {
            const item = rowById.get(id);
            return s + (item ? (item.baseUnitPrice ?? item.price) : 0);
          }, 0);
          const discountPerSet = Math.max(0, Math.round((baseSumOneSet - spec.targetPrice) * 100) / 100);
          if (discountPerSet > 0) {
            bundleDiscount += discountPerSet * completeSets;
            activeBundleLabels.push(`${spec.name}${completeSets > 1 ? ` x${completeSets}` : ''}`);
          }
        }
      });

      let standalonePizzaUnits = 0;
      cart.forEach(i => {
        if (!i.bundleGroupId && (i.categoryType || (i.skip_oven ? 'drink' : 'pizza')) === 'pizza') standalonePizzaUnits += i.qty;
      });

      drinkPrices.sort((a, b) => b - a);
      dessertPrices.sort((a, b) => b - a);

      const soloAutoCount = Math.min(standalonePizzaUnits, drinkPrices.length, dessertPrices.length);
      let soloAutoDiscount = 0;
      for (let idx = 0; idx < soloAutoCount; idx++) {
        const pairSum = drinkPrices[idx] + dessertPrices[idx];
        if (pairSum > 4.50) soloAutoDiscount += (pairSum - 4.50);
      }

      const extraPromoDisc = (typeof kioskPromo !== 'undefined' && kioskPromo.discount > 0) ? kioskPromo.discount : 0;
      const extraLoyDisc = (typeof kioskLoyalty !== 'undefined' && kioskLoyalty.can_redeem && kioskLoyalty.redeem) ? (kioskLoyalty.reward_value || 5) : 0;
      const menuDiscount = Math.min(subtotal, Math.round((bundleDiscount + soloAutoDiscount + extraPromoDisc + extraLoyDisc) * 100) / 100);
      const total = Math.max(0, Math.round((subtotal - menuDiscount) * 100) / 100);
      const lblParts = [];
      if (activeBundleLabels.length) lblParts.push(`REMISE ${activeBundleLabels.join(' + ').toUpperCase()}`);
      else if (soloAutoCount > 0) lblParts.push(`REMISE MENU SOLO (X${soloAutoCount})`);
      if (extraPromoDisc > 0) lblParts.push(`PROMO ${kioskPromo.code || 'AUTO'}`);
      if (extraLoyDisc > 0) lblParts.push('FIDÉLITÉ');
      const discountLabel = lblParts.length ? lblParts.join(' + ') : 'REMISE FORMULE';

      return { subtotal, menuDiscount, menuCount: activeBundleLabels.length + soloAutoCount, discountLabel, total, hasPizza: pizzaUnits > 0, hasDrink, hasDessert, hasSauce };
    }

    function findCatalogProductByName(name) {
      const target = normText(name);
      if (!target || !Array.isArray(catalog)) return null;
      let match = catalog.find(p => normText(p.name) === target);
      if (match) return match;
      match = catalog.find(p => { const pn = normText(p.name); return pn && (pn.includes(target) || target.includes(pn)); });
      if (match) return match;
      const words = target.split(/\s+/).filter(w => w.length >= 4);
      if (words.length > 0) match = catalog.find(p => words.some(w => normText(p.name).includes(w)));
      return match || null;
    }

    function openCartDrawer() { document.getElementById('modal-cart-drawer').classList.replace('hidden', 'flex'); }
    function closeCartDrawer() { document.getElementById('modal-cart-drawer').classList.replace('flex', 'hidden'); }

    function isCartItemOutOfStock(item) {
      const pid = Number(item?.productId);
      if (!pid) return false;
      const catProd = catalog.find(p => Number(p.id) === pid);
      return Boolean(catProd && catProd.stock_status === 'outofstock');
    }

    function showCartInlineError(message, actionsHtml = '') {
      const box = document.getElementById('cart-inline-error');
      const msgEl = document.getElementById('cart-inline-error-msg');
      const actEl = document.getElementById('cart-inline-error-actions');
      if (!box || !msgEl || !actEl) return;
      msgEl.innerText = message;
      actEl.innerHTML = actionsHtml;
      box.classList.remove('hidden');
      box.classList.remove('error-shake');
      void box.offsetWidth;
      box.classList.add('error-shake');
    }

    function clearCartInlineError() {
      const box = document.getElementById('cart-inline-error');
      if (box) box.classList.add('hidden');
    }

    function showCartNetworkError(detailMsg) {
      const box = document.getElementById('cart-network-error');
      const msgEl = document.getElementById('cart-network-error-msg');
      if (!box) return;
      if (msgEl) {
        msgEl.innerText = detailMsg || 'ERREUR RÉSEAU : VOTRE PANIER EST CONSERVÉ. VÉRIFIEZ LA CONNEXION ET RÉESSAYEZ.';
      }
      box.classList.remove('hidden');
      box.classList.remove('error-shake');
      void box.offsetWidth;
      box.classList.add('error-shake');
    }

    function clearCartNetworkError() {
      const box = document.getElementById('cart-network-error');
      if (box) box.classList.add('hidden');
    }

    function updateCartQty(rowId, delta) {
      const idx = cart.findIndex(x => x.rowId === rowId);
      if (idx < 0) return;
      const nextQty = cart[idx].qty + delta;
      if (nextQty <= 0) cart.splice(idx, 1);
      else cart[idx].qty = nextQty;
      clearCartInlineError();
      renderCart();
    }

    function duplicateCartRow(rowId) {
      const src = cart.find(x => x.rowId === rowId);
      if (!src) return;
      const copyId = `dup-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      cart.push({
        ...src,
        removals: Array.isArray(src.removals) ? [...src.removals] : [],
        extras: Array.isArray(src.extras) ? [...src.extras] : [],
        toppings: Array.isArray(src.toppings) ? [...src.toppings] : [],
        rowId: copyId, qty: 1, bundleGroupId: null, bundleName: ''
      });
      renderCart();
      showToast(`${src.name} DUPLIQUÉ`);
    }

    function removeCartRow(rowId) {
      cart = cart.filter(x => x.rowId !== rowId);
      renderCart();
      if (!cart.some(isCartItemOutOfStock)) clearCartInlineError();
    }

    function addKioskDrawerUpsell(prodId, btnEl) {
      const prod = catalog.find(p => p.id === prodId);
      if (!prod || prod.stock_status === 'outofstock') return;
      addDirectToCart(prod, btnEl);
    }

    function renderKioskCartUpsell(pricing) {
      const wrap = document.getElementById('kiosk-cart-upsell');
      const rail = document.getElementById('kiosk-cart-upsell-rail');
      if (!wrap || !rail) return;
      if (cart.length === 0) { wrap.classList.add('hidden'); return; }

      const inCartIds = new Set(cart.map(i => Number(i.productId)));
      const hasDrinkAny = pricing.hasDrink || cart.some(i => Boolean(i.menuDrink));
      const hasDessertAny = pricing.hasDessert;
      const hasSauceAny = pricing.hasSauce || cart.some(i => Boolean(i.includedSauce));
      const hasSideAny = cart.some(i => i.categoryType === 'side' || Boolean(i.menuSide));

      const picks = [];
      const addPool = (roles, limit) => {
        const list = catalog.filter(p => roles.includes(getProductRole(p)) && p.stock_status !== 'outofstock' && !inCartIds.has(Number(p.id)));
        for (let idx = 0; idx < list.length && picks.length < 3 && idx < limit; idx++) {
          if (!picks.some(x => x.id === list[idx].id)) picks.push(list[idx]);
        }
      };
      if (!hasDrinkAny) addPool(['drink'], 1);
      if (!hasDessertAny) addPool(['dessert'], 1);
      if (!hasSauceAny) addPool(['sauce'], 1);
      if (!hasSideAny && picks.length < 3) addPool(['side'], 1);
      if (picks.length < 3) addPool(['dessert', 'drink', 'sauce'], 3);

      if (picks.length === 0) { wrap.classList.add('hidden'); return; }
      wrap.classList.remove('hidden');
      rail.innerHTML = picks.slice(0, 3).map(p => {
        const img = p.images?.length ? p.images[0].src : '';
        const price = (parseFloat(p.price) || 0).toFixed(2).replace('.', ',');
        return `
          <div class="shrink-0 w-44 p-2.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-col justify-between gap-2">
            <div class="flex items-center gap-2">
              ${img ? `<img src="${img}" alt="" class="w-10 h-10 rounded-lg object-cover shrink-0 bg-[#FFFFFF]">` : ''}
              <div class="min-w-0">
                <div class="text-[11px] font-extrabold text-[#1A1A1A] leading-tight line-clamp-2">${escapeHtml(p.name)}</div>
                <div class="text-[11px] font-extrabold text-[#D62828] mt-0.5">+${price} €</div>
              </div>
            </div>
            <button type="button" data-card-btn data-kiosk-act="drawer-upsell" data-pid="${p.id}" class="btn-press-flat w-full py-1.5 rounded-lg bg-[#1A1A1A] hover:bg-[#D62828] text-[#FFFFFF] text-[11px] font-extrabold transition">+ Ajouter</button>
          </div>
        `;
      }).join('');
    }

    function renderCart() {
      const box = document.getElementById('cart-box');
      const promoBanner = document.getElementById('cart-menu-promo');
      const discountRow = document.getElementById('cart-discount-row');
      const bottomDiscountPill = document.getElementById('bottom-discount-pill');
      const checkoutBtn = document.getElementById('checkout-btn');
      const drawerCheckoutBtn = document.getElementById('drawer-checkout-btn');
      const clearBtn = document.getElementById('cart-clear-btn');
      const upsellWrap = document.getElementById('kiosk-cart-upsell');
      const totalItems = cart.reduce((acc, c) => acc + c.qty, 0);

      document.getElementById('cart-count-badge').innerText = totalItems;
      const itemsLblEl = document.getElementById('bottom-cart-items-label');
      if (itemsLblEl) itemsLblEl.innerText = `${totalItems} article${totalItems > 1 ? 's' : ''}`;
      box.innerHTML = '';

      if (cart.length === 0) {
        cartBundles = {};
        box.innerHTML = '<li class="text-center py-14 text-[#334155] text-sm font-semibold">Votre panier est vide — ajoutez un produit pour commencer</li>';
        promoBanner.classList.add('hidden');
        discountRow.classList.add('hidden');
        bottomDiscountPill.classList.add('hidden');
        if (upsellWrap) upsellWrap.classList.add('hidden');
        if (clearBtn) clearBtn.classList.add('hidden');
        const cartSumEl = document.getElementById('cart-sum');
        const drawerSumEl = document.getElementById('drawer-cart-sum');
        if (window.PHMotion) {
          window.PHMotion.animatePrice(cartSumEl, 0, fmtEurKiosk);
          window.PHMotion.animatePrice(drawerSumEl, 0, fmtEurKiosk);
        } else {
          cartSumEl.innerText = '0,00 €';
          drawerSumEl.innerText = '0,00 €';
        }

        checkoutBtn.disabled = false;
        checkoutBtn.className = 'px-5 sm:px-8 py-4 rounded-2xl font-display text-base sm:text-xl font-black bg-[#E5E7EB] text-[#9CA3AF] cursor-pointer flex items-center gap-2';
        drawerCheckoutBtn.disabled = false;
        drawerCheckoutBtn.className = 'w-full py-4 rounded-2xl font-display text-lg font-black bg-[#E5E7EB] text-[#9CA3AF] cursor-pointer';
        window.dispatchEvent(new CustomEvent('ph:kiosk-cart-updated', { detail: { totalItems: 0, items: [] } }));
        return;
      }

      if (clearBtn) clearBtn.classList.remove('hidden');
      const pricing = computeCartPricing();

      const hasDrinkOrMenu = pricing.hasDrink || cart.some(i => Boolean(i.menuDrink));
      if (pricing.hasPizza && (!hasDrinkOrMenu || !pricing.hasDessert)) promoBanner.classList.remove('hidden');
      else promoBanner.classList.add('hidden');

      let hasOosInCart = false;
      cart.forEach(i => {
        const s = i.price * i.qty;
        const safeRowId = i.rowId.replace(/'/g, "\\'");
        const isOos = isCartItemOutOfStock(i);
        if (isOos) hasOosInCart = true;

        const detailChips = [];
        const menuLines = [];
        if (isOos) {
          detailChips.push('<span class="inline-block bg-[#D62828] text-[#FFFFFF] px-2.5 py-0.5 rounded-full text-[10px] font-bold">VICTIME DE SON SUCCÈS — À RETIRER</span>');
        }
        if (i.menuTier) detailChips.push(`<span class="inline-block bg-[#FEF3C7] text-[#92400E] px-2 py-0.5 rounded-full text-[10px] font-extrabold">${escapeHtml(i.menuTier)}</span>`);
        if (i.bundleName) detailChips.push(`<span class="inline-block bg-[#FEF3C7] text-[#92400E] px-2 py-0.5 rounded-full text-[10px] font-bold">${escapeHtml(i.bundleName)}</span>`);
        if (i.size || i.crust || i.base) {
          detailChips.push(`<span class="block w-full text-[11px] font-medium text-[#334155]">${escapeHtml([i.size, i.crust, i.base].filter(Boolean).join(' • '))}</span>`);
        }
        if (i.cooking) detailChips.push(`<span class="inline-block bg-[#FEF3C7] text-[#92400E] px-2 py-0.5 rounded-full text-[10px] font-extrabold">🔥 ${escapeHtml(i.cooking)}</span>`);
        if (i.flavor) detailChips.push(`<span class="inline-block bg-[#EFF6FF] text-[#1D4ED8] px-2 py-0.5 rounded-full text-[10px] font-bold">${escapeHtml(i.flavor)}${i.chantilly ? ` • ${escapeHtml(i.chantilly)}` : ''}</span>`);
        if (i.menuSide) menuLines.push(`<div class="text-[11px] font-semibold text-[#374151] pl-2 border-l-2 border-[#D62828]">↳ Accompagnement : ${escapeHtml(i.menuSide)}</div>`);
        if (i.menuDrink) menuLines.push(`<div class="text-[11px] font-semibold text-[#374151] pl-2 border-l-2 border-[#D62828]">↳ Boisson : ${escapeHtml(i.menuDrink)}</div>`);
        if (i.includedSauce) {
          if (i.menuTier) menuLines.push(`<div class="text-[11px] font-semibold text-[#374151] pl-2 border-l-2 border-[#D62828]">↳ Sauces : ${escapeHtml(i.includedSauce)}</div>`);
          else detailChips.push(`<span class="inline-block bg-[#F7F7F8] text-[#374151] px-2 py-0.5 rounded-full text-[10px] font-semibold">Sauces : ${escapeHtml(i.includedSauce)}</span>`);
        }
        if (Array.isArray(i.removals) && i.removals.length) {
          i.removals.forEach(r => detailChips.push(`<span class="inline-block bg-[#FEE2E2] text-[#B91C1C] px-2 py-0.5 rounded-full text-[10px] font-bold">${escapeHtml(r)}</span>`));
        }
        const extrasArr = (Array.isArray(i.extras) && i.extras.length) ? i.extras : (Array.isArray(i.toppings) ? i.toppings : []);
        if (extrasArr.length) {
          extrasArr.forEach(ex => detailChips.push(`<span class="inline-block bg-[#DCFCE7] text-[#166534] px-2 py-0.5 rounded-full text-[10px] font-bold">+ ${escapeHtml(ex)}</span>`));
        }
        if (i.note) detailChips.push(`<span class="inline-block bg-[#FEF3C7] text-[#92400E] px-2 py-0.5 rounded-full text-[10px] font-bold">Note : ${escapeHtml(i.note)}</span>`);

        box.innerHTML += `
          <li class="ph-line-enter ${isOos ? 'cart-item-oos bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3.5 mb-2' : 'py-3.5'}">
            <div class="flex justify-between items-start gap-2">
              <div class="flex-1 min-w-0">
                <p class="font-display text-sm font-extrabold text-[#1A1A1A] leading-tight ${isOos ? 'line-through text-[#D62828]' : ''}">${i.qty}x ${escapeHtml(i.name)}</p>
                ${detailChips.length ? `<div class="mt-1.5 flex flex-wrap gap-1">${detailChips.join('')}</div>` : ''}
                ${menuLines.length ? `<div class="mt-1.5 space-y-0.5">${menuLines.join('')}</div>` : ''}
                <p class="text-[11px] font-medium text-[#334155] mt-1">${fmtEurKiosk(i.price)} / u</p>
              </div>
              <span class="font-display text-base font-extrabold text-[#1A1A1A] shrink-0">${fmtEurKiosk(s)}</span>
            </div>
            ${isOos ? `
              <div class="mt-2.5 flex justify-end">
                <button type="button" data-kiosk-act="remove-row" data-row="${escapeHtml(i.rowId)}" class="btn-press px-3.5 py-2 bg-[#D62828] text-[#FFFFFF] text-xs font-bold rounded-xl">
                  Supprimer cet article
                </button>
              </div>
            ` : `
              <div class="flex items-center justify-between mt-3">
                <div class="flex items-center gap-1.5">
                  <button type="button" data-kiosk-act="update-qty" data-row="${escapeHtml(i.rowId)}" data-delta="-1" class="w-8 h-8 rounded-lg bg-[#F7F7F8] hover:bg-[#ECECEF] text-sm font-bold text-[#1A1A1A]">-</button>
                  <span class="px-2 text-xs font-extrabold">${i.qty}</span>
                  <button type="button" data-kiosk-act="update-qty" data-row="${escapeHtml(i.rowId)}" data-delta="1" class="w-8 h-8 rounded-lg bg-[#F7F7F8] hover:bg-[#ECECEF] text-sm font-bold text-[#1A1A1A]">+</button>
                </div>
                <div class="flex items-center gap-1.5">
                  <button type="button" data-kiosk-act="dup-row" data-row="${escapeHtml(i.rowId)}" class="px-3 h-8 rounded-lg bg-[#F7F7F8] hover:bg-[#ECECEF] text-[11px] font-bold text-[#374151]">Dupliquer</button>
                  <button type="button" data-kiosk-act="remove-row" data-row="${escapeHtml(i.rowId)}" class="w-8 h-8 rounded-lg bg-[#FEF2F2] text-[#D62828] text-xs font-bold">&#10005;</button>
                </div>
              </div>
            `}
          </li>`;
      });

      renderKioskCartUpsell(pricing);

      if (hasOosInCart) {
        showCartInlineError('ARTICLE ÉPUISÉ (Ruptures de stock) : RETIREZ LES ARTICLES EN ROUGE POUR CONTINUER.');
      }

      if (pricing.menuDiscount > 0) {
        discountRow.classList.remove('hidden');
        document.getElementById('cart-discount-label').innerText = pricing.discountLabel;
        document.getElementById('cart-discount-val').innerText = `-${fmtEurKiosk(pricing.menuDiscount)}`;
        bottomDiscountPill.classList.remove('hidden');
        bottomDiscountPill.innerText = `${pricing.discountLabel} (-${fmtEurKiosk(pricing.menuDiscount)})`;
      } else {
        discountRow.classList.add('hidden');
        bottomDiscountPill.classList.add('hidden');
      }

      const cartSumEl = document.getElementById('cart-sum');
      const drawerSumEl = document.getElementById('drawer-cart-sum');
      const upsellLiveEl = document.getElementById('upsell-live-total');
      const upsellCtaEl = document.getElementById('upsell-cta-total');
      const payTotalEl = document.getElementById('method-total-amount');
      if (window.PHMotion) {
        window.PHMotion.animatePrice(cartSumEl, pricing.total, fmtEurKiosk);
        window.PHMotion.animatePrice(drawerSumEl, pricing.total, fmtEurKiosk);
        if (upsellLiveEl) window.PHMotion.animatePrice(upsellLiveEl, pricing.total, fmtEurKiosk);
        if (upsellCtaEl) window.PHMotion.animatePrice(upsellCtaEl, pricing.total, fmtEurKiosk);
        if (payTotalEl) window.PHMotion.animatePrice(payTotalEl, pricing.total, fmtEurKiosk);
      } else {
        const sumTxt = fmtEurKiosk(pricing.total);
        cartSumEl.innerText = sumTxt;
        drawerSumEl.innerText = sumTxt;
        if (upsellLiveEl) upsellLiveEl.innerText = sumTxt;
        if (upsellCtaEl) upsellCtaEl.innerText = sumTxt;
        if (payTotalEl) payTotalEl.innerText = sumTxt;
      }

      checkoutBtn.disabled = false;
      checkoutBtn.className = 'ph-cta-pulse px-5 sm:px-8 py-4 rounded-2xl font-display text-base sm:text-xl font-black bg-[#D62828] hover:bg-[#B91C1C] text-[#FFFFFF] cursor-pointer flex items-center gap-2';
      drawerCheckoutBtn.disabled = false;
      drawerCheckoutBtn.className = 'btn-press w-full py-4 rounded-2xl font-display text-lg font-black bg-[#D62828] hover:bg-[#B91C1C] text-[#FFFFFF] cursor-pointer';
      drawerCheckoutBtn.innerText = `TERMINER MA COMMANDE (${fmtEurKiosk(pricing.total)})`;
      window.dispatchEvent(new CustomEvent('ph:kiosk-cart-updated', {
        detail: {
          totalItems,
          total: pricing.total,
          items: cart.map(c => ({ id: c.id, rowId: c.rowId, name: c.name, price: c.price, qty: c.qty }))
        }
      }));
    }

    window.__phKioskCartBridge = {
      getCart: () => cart.map(c => ({ id: c.id, rowId: c.rowId, name: c.name, price: c.price, qty: c.qty })),
      getTotalText: () => document.getElementById('cart-sum')?.textContent || '0,00 €',
      addOrOpen: (pid, el) => handleProductClick(Number(pid), el),
      updateRowQty: (rowId, delta) => updateCartQty(String(rowId || ''), Number(delta || 0)),
      clearCart: () => { const cb = document.getElementById('cart-clear-btn'); if (cb) cb.click(); },
      openDrawer: () => openCartDrawer(),
      triggerCheckout: () => { const b = document.getElementById('checkout-btn'); if (b) b.click(); },
      changeProductQty: (pid, delta, el) => {
        const rows = cart.filter(c => Number(c.id) === Number(pid));
        if (!rows.length) {
          if (delta > 0) handleProductClick(Number(pid), el);
          return;
        }
        if (delta > 0) {
          const prod = catalog.find(p => Number(p.id) === Number(pid));
          const role = prod ? getProductRole(prod) : '';
          if (role === 'bundle' || ['pizza', 'burger', 'panuozzo', 'bistrot', 'side', 'sundae', 'milkshake'].includes(role)) {
            handleProductClick(Number(pid), el);
            return;
          }
        }
        updateCartQty(rows[rows.length - 1].rowId, delta);
      }
    };

    function validateCartReadyForCheckout() {
      clearCartNetworkError();
      if (cart.length === 0) {
        openCartDrawer();
        showCartInlineError(
          'PANIER VIDE : AJOUTEZ AU MOINS UN ARTICLE AVANT DE COMMANDER.',
          '<button type="button" data-kiosk-act="browse-menu" class="px-3.5 py-2 rounded-lg bg-[#FFFFFF] text-[#1A1A1A] font-display text-xs font-bold">PARCOURIR LA CARTE</button>'
        );
        return false;
      }
      if (!orderType || !String(orderType).trim()) {
        openCartDrawer();
        showCartInlineError(
          'MODE DE SERVICE REQUIS : CHOISISSEZ SUR PLACE OU À EMPORTER.',
          '<button type="button" data-kiosk-act="select-type" data-val="Sur Place" class="px-3.5 py-2 rounded-lg bg-[#FFFFFF] text-[#1A1A1A] font-display text-xs font-bold">Sur place</button>'
          + '<button type="button" data-kiosk-act="select-type" data-val="À Emporter" class="px-3.5 py-2 rounded-lg bg-[#1A1A1A] text-[#FFFFFF] font-display text-xs font-bold">À emporter</button>'
        );
        return false;
      }
      const oosItem = cart.find(isCartItemOutOfStock);
      if (oosItem) {
        openCartDrawer();
        renderCart();
        showCartInlineError(`ARTICLE ÉPUISÉ : « ${oosItem.name} » N'EST PLUS DISPONIBLE. RETIREZ-LE POUR CONTINUER.`);
        const firstOos = document.querySelector('#cart-box .cart-item-oos');
        if (firstOos) firstOos.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return false;
      }
      clearCartInlineError();
      return true;
    }

    function handleCheckoutAttempt() {
      if (!validateCartReadyForCheckout()) return;
      closeCartDrawer();
      if (window.__PH_KIOSK_UPSELL_ENABLED__ === false) {
        openPaymentMethodModal();
        return;
      }
      openUpsellModal();
    }

    // ÉCRAN DÉDIÉ DE RECOMMANDATIONS "ET AVEC CECI ?" (UPSELL PLEIN CADRE FAÇON MCDO)
    function closeUpsellModal() { document.getElementById('modal-upsell').classList.replace('flex', 'hidden'); }

    function addUpsellById(productId, btnEl) {
      const prod = catalog.find(p => p.id === productId);
      if (!prod || prod.stock_status === 'outofstock') return;
      const role = getProductRole(prod);
      const skip = isSkipOvenProduct(prod);
      const unitPrice = parseFloat(prod.price) || 0;
      const rowId = `direct-${prod.id}`;
      const existing = cart.find(x => x.rowId === rowId && !x.bundleGroupId);
      if (existing) existing.qty += 1;
      else {
        cart.push({
          rowId, productId: prod.id, name: prod.name,
          size: '', crust: '', base: '', removals: [], extras: [], toppings: [], note: '', includedSauce: '',
          menuTier: '', menuSide: '', menuDrink: '', cooking: '', flavor: '', chantilly: '',
          skip_oven: skip, categoryType: role, baseUnitPrice: unitPrice, price: unitPrice, qty: 1
        });
      }
      const img = prod.images?.length ? prod.images[0].src : '';
      const target = document.getElementById('upsell-pay-cta') || document.getElementById('upsell-live-total');
      if (window.PHMotion && btnEl && target) {
        window.PHMotion.flyToCart(btnEl, target, img);
      }
      if (btnEl) {
        btnEl.innerText = '✓ AJOUTÉ';
        btnEl.className = 'w-full py-3.5 rounded-2xl bg-[#16A34A] text-[#FFFFFF] font-display text-sm sm:text-base font-black shadow-md';
      }
      renderCart();
      showToast(`${prod.name} ajouté`, img);
    }

    function openUpsellModal() {
      if (!validateCartReadyForCheckout()) return;
      const pricing = computeCartPricing();
      const grid = document.getElementById('upsell-items-grid');
      const inCartIds = new Set(cart.map(i => Number(i.productId)));
      const hasDrinkAny = pricing.hasDrink || cart.some(i => Boolean(i.menuDrink));
      const hasDessertAny = pricing.hasDessert || cart.some(i => ['dessert', 'sundae', 'milkshake'].includes(i.categoryType));
      const hasSideAny = cart.some(i => i.categoryType === 'side' || Boolean(i.menuSide));
      const hasSauceAny = pricing.hasSauce || cart.some(i => Boolean(i.includedSauce));

      const suggestions = [];
      // Priorité aux produits choisis par le restaurateur dans WordPress > Ma Carte > Upsell
      const modCfg = (window.__PH_TENANT_CONFIG__ && window.__PH_TENANT_CONFIG__.modules) || {};
      const pinnedRaw = modCfg.kioskUpsellProductIds;
      const pinnedIds = Array.isArray(pinnedRaw)
        ? pinnedRaw.map((x) => Number(x)).filter((x) => x > 0)
        : String(pinnedRaw || '').split(',').map((x) => Number(x.trim())).filter((x) => x > 0);
      if (pinnedIds.length) {
        pinnedIds.forEach((pid) => {
          const prod = catalog.find((p) => Number(p.id) === pid && p.stock_status !== 'outofstock' && !inCartIds.has(pid));
          if (prod && !suggestions.some((s) => s.prod.id === prod.id)) {
            suggestions.push({ prod, label: 'Suggestion du Chef' });
          }
        });
      }

      const pushRole = (roles, label, maxCount) => {
        const pool = catalog.filter(p => roles.includes(getProductRole(p)) && p.stock_status !== 'outofstock' && !inCartIds.has(Number(p.id)) && !suggestions.some(s => s.prod.id === p.id));
        pool.slice(0, maxCount).forEach(prod => suggestions.push({ prod, label }));
      };

      if (!hasDessertAny) pushRole(['dessert', 'sundae', 'milkshake'], '🍨 Dessert', 2);
      if (!hasSideAny) pushRole(['side'], '🍟 Accompagnement', 1);
      if (!hasDrinkAny) pushRole(['drink'], '🥤 Boisson fraîche', 1);
      if (!hasSauceAny) pushRole(['sauce'], '🌶️ Sauce maison', 1);
      // Garantit toujours 4 cartes riches et cohérentes
      if (suggestions.length < 4) pushRole(['dessert', 'sundae', 'milkshake'], '🍨 Gourmandise', 2);
      if (suggestions.length < 4) pushRole(['side'], '🍟 À partager', 2);
      if (suggestions.length < 4) pushRole(['drink'], '🥤 Boisson', 2);
      if (suggestions.length < 4) pushRole(['sauce'], '🌶️ Sauce', 2);

      if (suggestions.length === 0) { goToPayment(); return; }

      const liveEl = document.getElementById('upsell-live-total');
      const ctaEl = document.getElementById('upsell-cta-total');
      if (liveEl) liveEl.innerText = fmtEurKiosk(pricing.total);
      if (ctaEl) ctaEl.innerText = fmtEurKiosk(pricing.total);

      grid.innerHTML = suggestions.slice(0, 4).map(({ prod, label }) => {
        const img = prod.images?.length ? prod.images[0].src : 'https://images.unsplash.com/photo-1513104890138-7c749659a591?w=600';
        const priceVal = fmtEurKiosk(parseFloat(prod.price) || 0);
        return `
          <div class="bg-[#FFFFFF] rounded-3xl border border-[#ECECEF] shadow-[0_12px_30px_rgba(0,0,0,0.07)] overflow-hidden flex flex-col justify-between">
            <div>
              <div class="aspect-[4/3] w-full relative overflow-hidden bg-[#F7F7F8]">
                <img src="${escapeHtml(img)}" alt="${escapeHtml(prod.name)}" class="w-full h-full object-cover">
                <span class="absolute top-3 left-3 bg-[#FFFFFF]/95 text-[#1A1A1A] text-[11px] font-black px-3 py-1 rounded-full shadow-sm">${label}</span>
              </div>
              <div class="p-4 pb-2">
                <p class="font-display font-black text-lg text-[#1A1A1A] leading-snug line-clamp-2">${escapeHtml(prod.name)}</p>
                <p class="text-xs text-[#334155] font-medium mt-1 line-clamp-2">${escapeHtml(stripHtml(prod.short_description) || 'Ajout immédiat à votre commande')}</p>
              </div>
            </div>
            <div class="p-4 pt-2">
              <button type="button" data-kiosk-act="add-upsell" data-pid="${prod.id}" class="btn-press w-full py-3.5 rounded-2xl bg-[#1A1A1A] hover:bg-[#D62828] text-[#FFFFFF] font-display text-sm sm:text-base font-black">
                + AJOUTER (${priceVal})
              </button>
            </div>
          </div>
        `;
      }).join('');

      const soloBtn = document.getElementById('upsell-menu-solo-btn');
      if (pricing.hasPizza && (!hasDrinkAny || !hasDessertAny)) soloBtn.classList.remove('hidden');
      else soloBtn.classList.add('hidden');

      document.getElementById('modal-upsell').classList.replace('hidden', 'flex');
    }

    // TUNNEL DE PAIEMENT & TRANSMISSION
    function syncPaySlotToDrawer(val) {
      const dr = document.getElementById('kiosk-slot-select');
      if (dr) dr.value = val;
    }

    function kioskApplyPromoFromPayment() {
      const pInp = document.getElementById('pay-promo-input');
      const dInp = document.getElementById('kiosk-promo-input');
      if (pInp && dInp) dInp.value = pInp.value;
      kioskApplyPromo();
    }

    function kioskCheckLoyaltyFromPayment() {
      const pInp = document.getElementById('pay-loyalty-phone');
      const dInp = document.getElementById('kiosk-loyalty-phone');
      if (pInp && dInp) dInp.value = pInp.value;
      kioskCheckLoyalty();
    }

    function goToPayment() {
      if (isProcessingOrder || !validateCartReadyForCheckout()) return;
      document.getElementById('modal-upsell').classList.replace('flex', 'hidden');
      const pricing = computeCartPricing();
      const totalEl = document.getElementById('method-total-amount');
      if (totalEl) totalEl.innerText = fmtEurKiosk(pricing.total);
      const dSlot = document.getElementById('kiosk-slot-select');
      const pSlot = document.getElementById('pay-slot-select');
      if (dSlot && pSlot) {
        pSlot.innerHTML = dSlot.innerHTML;
        pSlot.value = dSlot.value;
      }
      const dPromo = document.getElementById('kiosk-promo-input');
      const pPromo = document.getElementById('pay-promo-input');
      if (dPromo && pPromo) pPromo.value = dPromo.value;
      const dLoy = document.getElementById('kiosk-loyalty-phone');
      const pLoy = document.getElementById('pay-loyalty-phone');
      if (dLoy && pLoy) pLoy.value = dLoy.value;
      document.getElementById('modal-payment-method').classList.replace('hidden', 'flex');
    }

    function closePaymentMethodModal() {
      const m = document.getElementById('modal-payment-method');
      if (m) m.classList.replace('flex', 'hidden');
    }

    function startPaymentFlow(method, title) {
      if (isProcessingOrder) return;
      isProcessingOrder = true;
      clearAllInactivityTimers();
      selectedPaymentMethod = method || 'kiosk_nfc';
      selectedPaymentTitle = title || 'Carte Bancaire (TPE)';
      if (paymentResetTimer) clearTimeout(paymentResetTimer);
      if (confirmCountdownInterval) { clearInterval(confirmCountdownInterval); confirmCountdownInterval = null; }

      closePaymentMethodModal();
      document.getElementById('modal-payment').classList.replace('hidden', 'flex');
      document.getElementById('payment-processing-box').classList.remove('hidden');
      document.getElementById('payment-qr-box').classList.add('hidden');
      document.getElementById('payment-qrcode').innerHTML = '';
      document.getElementById('payment-amount').innerText = document.getElementById('cart-sum').innerText;

      const iconEl = document.getElementById('nfc-icon');
      const isCounter = selectedPaymentMethod === 'cod';
      iconEl.className = 'w-20 h-20 rounded-2xl bg-[#FEF2F2] text-[#D62828] flex items-center justify-center mb-5';
      iconEl.innerHTML = isCounter
        ? '<svg class="w-10 h-10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="6" width="20" height="12"/><circle cx="12" cy="12" r="2.5"/></svg>'
        : '<svg class="w-10 h-10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="5" width="20" height="14"/><line x1="2" y1="10" x2="22" y2="10"/></svg>';
      document.getElementById('payment-title').innerText = isCounter ? 'Règlement au comptoir' : 'Paiement sans contact';
      document.getElementById('payment-subtitle').innerText = isCounter
        ? 'Édition du ticket comptoir en cours...'
        : 'Présentez votre carte sur le terminal TPE';

      setTimeout(() => {
        iconEl.className = 'w-20 h-20 rounded-2xl bg-[#DCFCE7] text-[#16A34A] flex items-center justify-center mb-5';
        iconEl.innerHTML = '<svg class="w-10 h-10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>';
        document.getElementById('payment-title').innerText = isCounter ? 'Commande enregistrée' : 'Paiement accepté';
        document.getElementById('payment-subtitle').innerText = isCounter
          ? 'Enregistrement pour règlement en caisse...'
          : 'Transmission en cuisine...';

        setTimeout(() => { submitOrderMotion(); }, 700);
      }, isCounter ? 700 : 1400);
    }

    function renderOrderQrCode(orderId) {
      const trackUrl = `${window.location.origin}/track.html?order=${orderId}&tenant=${encodeURIComponent(window.PH_TENANT_ID || 'default')}`;
      document.getElementById('payment-processing-box').classList.add('hidden');
      document.getElementById('qr-order-number').innerText = `#${orderId}`;
      document.getElementById('qr-track-link').href = trackUrl;
      const isDine = normText(orderType).includes('place') || normText(orderType).includes('table');
      const isCounter = selectedPaymentMethod === 'cod' || selectedPaymentMethod === 'cash';
      const payBadge = isCounter ? 'À régler en caisse' : 'Carte TPE';
      document.getElementById('qr-service-badge').innerText = `${isDine ? 'Sur Place' : 'À Emporter'} • ${payBadge}`;

      const printerEnabled = isKioskTicketPrinterEnabled();
      const reprintBtn = document.getElementById('qr-reprint-btn');
      const trackLinkEl = document.getElementById('qr-track-link');
      if (reprintBtn) reprintBtn.classList.toggle('hidden', !printerEnabled);
      if (trackLinkEl) trackLinkEl.classList.toggle('col-span-2', !printerEnabled);

      const pillEl = document.getElementById('qr-confirm-pill');
      const instrEl = document.getElementById('qr-instruction-banner');
      if (isCounter) {
        if (pillEl) {
          pillEl.className = 'inline-block bg-[#FEF3C7] text-[#92400E] rounded-full text-xs font-extrabold uppercase tracking-wider px-4 py-1';
          pillEl.textContent = 'Règlement au comptoir requis';
        }
        if (instrEl) {
          instrEl.className = 'text-sm sm:text-base font-extrabold bg-[#FFFBEB] border-2 border-[#F59E0B] text-[#92400E] rounded-2xl px-4 py-3 mt-2';
          instrEl.textContent = printerEnabled
            ? `Commande #${orderId} enregistrée — Récupérez votre ticket et rendez-vous en caisse pour régler.`
            : `Commande #${orderId} enregistrée — Rendez-vous en caisse avec ce numéro ou scannez le QR code.`;
        }
      } else {
        if (pillEl) {
          pillEl.className = 'inline-block bg-[#DCFCE7] text-[#166534] rounded-full text-xs font-extrabold uppercase tracking-wider px-4 py-1';
          pillEl.textContent = 'Commande confirmée !';
        }
        if (instrEl) {
          instrEl.className = 'text-sm font-extrabold bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] rounded-2xl px-4 py-2.5 mt-2';
          instrEl.textContent = printerEnabled
            ? `Commande #${orderId} payée — Votre ticket s'imprime ci-dessous. Suivez votre numéro sur l'écran.`
            : `Commande #${orderId} payée — Scannez le QR code ou retenez votre numéro pour suivre la préparation.`;
        }
      }

      const recapEl = document.getElementById('qr-order-recap');
      const pricing = computeCartPricing();
      recapEl.innerHTML = cart.map(i => `<div class="flex justify-between gap-2"><span>${i.qty}x ${escapeHtml(i.name)}</span><span class="font-bold">${(i.price * i.qty).toFixed(2)} €</span></div>`).join('')
        + (pricing.menuDiscount > 0 ? `<div class="flex justify-between text-[#16A34A] font-bold"><span>${escapeHtml(pricing.discountLabel)}</span><span>-${pricing.menuDiscount.toFixed(2)} €</span></div>` : '')
        + `<div class="flex justify-between pt-2 mt-2 border-t border-[#ECECEF] font-extrabold text-[#1A1A1A]"><span>Total</span><span>${pricing.total.toFixed(2)} €</span></div>`;

      const qrBox = document.getElementById('payment-qrcode');
      qrBox.innerHTML = '';

      if (typeof QRCode !== 'undefined') {
        new QRCode(qrBox, { text: trackUrl, width: 165, height: 165, colorDark: '#111111', colorLight: '#ffffff' });
      } else {
        qrBox.innerHTML = `<img src="https://api.qrserver.com/v1/create-qr-code/?size=165x165&data=${encodeURIComponent(trackUrl)}" alt="QR Code suivi commande" class="w-[165px] h-[165px]">`;
      }
      document.getElementById('payment-qr-box').classList.remove('hidden');
      // Relance l'animation de dessin de la coche verte SVG
      const svgWrap = document.getElementById('confirm-svg-check-wrap');
      if (svgWrap) {
        svgWrap.innerHTML = `<svg class="w-20 h-20" viewBox="0 0 56 56" fill="none"><circle class="ph-svg-check-circle" cx="28" cy="28" r="25" stroke="#16A34A" stroke-width="4" fill="#DCFCE7"/><path class="ph-svg-check-tick" d="M17 29L24.5 36.5L39.5 21" stroke="#16A34A" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
      }

      const receiptEl = document.getElementById('kiosk-thermal-receipt');
      if (receiptEl) {
        const themeCfg = window.__PH_ACTIVE_THEME_CFG__ || {};
        const wl = window.pizzaHubBranding || { brand_name: themeCfg.brandName || 'Mon Restaurant', address: themeCfg.address || '' };
        const nowStr = new Date().toLocaleString('fr-FR');
        receiptEl.innerHTML = `
          <div style="text-align:center;border-bottom:1px dashed #000;padding-bottom:6px;margin-bottom:6px;">
            <div style="font-size:16px;font-weight:900;">${escapeHtml(wl.brand_name)}</div>
            ${wl.address ? `<div style="font-size:10px;">${escapeHtml(wl.address)}</div>` : ''}
            <div style="font-size:22px;font-weight:900;margin:4px 0;">TICKET #${orderId}</div>
            <div>${isDine ? 'SUR PLACE' : 'A EMPORTER'} - ${payBadge}</div>
            <div style="font-size:10px;">${nowStr}</div>
          </div>
          <div>
            ${cart.map(i => `<div style="display:flex;justify-content:space-between;"><span>${i.qty}x ${escapeHtml(i.name)}</span><span>${(i.price * i.qty).toFixed(2)} EUR</span></div>`).join('')}
            ${pricing.menuDiscount > 0 ? `<div style="display:flex;justify-content:space-between;"><span>${escapeHtml(pricing.discountLabel)}</span><span>-${pricing.menuDiscount.toFixed(2)} EUR</span></div>` : ''}
          </div>
          <div style="border-top:1px dashed #000;margin-top:6px;padding-top:6px;display:flex;justify-content:space-between;font-weight:900;font-size:14px;">
            <span>TOTAL TTC</span><span>${pricing.total.toFixed(2)} EUR</span>
          </div>
          <div style="text-align:center;margin-top:8px;">
            <img src="https://api.qrserver.com/v1/create-qr-code/?size=110x110&data=${encodeURIComponent(trackUrl)}" alt="QR Suivi" style="width:110px;height:110px;display:inline-block;">
            <div style="font-size:9px;margin-top:3px;">Scannez pour suivre la cuisson en direct</div>
          </div>
          <div style="text-align:center;margin-top:6px;font-size:10px;">Merci pour votre commande ! Suivi en salle.</div>
        `;
        window.__lastKioskTicket = {
          kind: 'CLIENT',
          brand_name: (window.__PH_ACTIVE_THEME_CFG__ && window.__PH_ACTIVE_THEME_CFG__.brandName) || wl.brand_name || 'Mon Restaurant',
          address: wl.address || '',
          order_id: orderId,
          service: isDine ? 'SUR PLACE' : 'A EMPORTER',
          scheduled_slot: document.getElementById('kiosk-slot-select')?.value || '',
          payment_label: payBadge,
          track_url: trackUrl,
          discount_label: pricing.menuDiscount > 0 ? pricing.discountLabel : '',
          discount_amount: pricing.menuDiscount,
          total: pricing.total,
          items: cart.map(i => ({ qty: i.qty, name: i.name, total: i.price * i.qty, details: [i.menuTier, i.size, i.crust, i.cooking, i.menuSide, i.menuDrink, i.note].filter(Boolean) }))
        };
        if (printerEnabled) {
          setTimeout(() => { printKioskReceipt(true); }, 250);
        }
      }
    }

    function isKioskTicketPrinterEnabled() {
      const qPrinter = new URLSearchParams(location.search).get('printer');
      if (qPrinter === '0' || qPrinter === 'false') return false;
      if (qPrinter === '1' || qPrinter === 'true') return true;
      const cfg = window.__PH_TENANT_CONFIG__ || {};
      if (cfg.modules && cfg.modules.kioskEnableTicketPrinter === false) return false;
      return true;
    }

    async function printKioskReceipt(isAuto) {
      if (!isKioskTicketPrinterEnabled()) return;
      if (window.__lastKioskTicket) {
        try {
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 900);
          const r = await fetch('http://localhost:9100/print', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(window.__lastKioskTicket),
            signal: ctrl.signal
          });
          clearTimeout(t);
          if (r.ok) return;
        } catch (e) {}
      }
      const allowBrowserAuto = !isAuto || window.matchMedia('(display-mode: fullscreen)').matches || window.matchMedia('(display-mode: standalone)').matches || new URLSearchParams(location.search).get('autoprint') === '1';
      if (allowBrowserAuto) {
        try { window.print(); } catch (e) {}
      }
    }

    function resetAfterPayment() {
      if (paymentResetTimer) { clearTimeout(paymentResetTimer); paymentResetTimer = null; }
      if (confirmCountdownInterval) { clearInterval(confirmCountdownInterval); confirmCountdownInterval = null; }
      cart = [];
      cartBundles = {};
      renderCart();
      document.getElementById('payment-qr-box').classList.add('hidden');
      document.getElementById('payment-processing-box').classList.remove('hidden');
      document.getElementById('modal-payment').classList.replace('flex', 'hidden');
      isProcessingOrder = false;
      showSplashScreen();
    }

    async function submitOrderMotion() {
      const pricing = computeCartPricing();
      const lineItems = cart.map(i => {
        const pid = Number(i.productId);
        const hasValidPid = Number.isInteger(pid) && pid > 0 && pid !== 999;
        const lineTotal = (i.price * i.qty).toFixed(2);
        const extrasArr = (Array.isArray(i.extras) && i.extras.length) ? i.extras : (Array.isArray(i.toppings) ? i.toppings : []);
        const removalsArr = Array.isArray(i.removals) ? i.removals : [];

        if (i.skip_oven) {
          const metaData = [{ key: '_skip_oven', value: '1' }];
          if (i.bundleName) metaData.push({ key: 'Formule', value: i.bundleName });
          if (i.flavor) metaData.push({ key: 'Parfum', value: i.flavor });
          if (i.chantilly) metaData.push({ key: 'Chantilly', value: i.chantilly });
          if (extrasArr.length) metaData.push({ key: 'Extras', value: extrasArr.join(', ') });
          const item = {
            name: i.name, quantity: i.qty, price: i.price, subtotal: lineTotal, total: lineTotal,
            skip_oven: true, bundle_name: i.bundleName || '',
            flavor: i.flavor || '', chantilly: i.chantilly || '', extras: extrasArr,
            meta_data: metaData
          };
          if (hasValidPid) item.product_id = pid;
          return item;
        }

        const metaData = [];
        if (i.menuTier) metaData.push({ key: 'Menu', value: i.menuTier });
        if (i.size) metaData.push({ key: 'Format', value: i.size });
        if (i.crust) metaData.push({ key: 'Pâte', value: i.crust });
        if (i.base) metaData.push({ key: 'Base', value: i.base });
        if (i.cooking) metaData.push({ key: 'Cuisson', value: i.cooking });
        if (i.menuSide) metaData.push({ key: 'Accompagnement', value: i.menuSide });
        if (i.menuDrink) metaData.push({ key: 'Boisson', value: i.menuDrink });
        if (i.includedSauce) metaData.push({ key: 'Sauces incluses', value: i.includedSauce });
        if (i.flavor) metaData.push({ key: 'Parfum', value: i.flavor });
        if (i.chantilly) metaData.push({ key: 'Chantilly', value: i.chantilly });
        if (removalsArr.length) metaData.push({ key: 'Retraits', value: removalsArr.join(', ') });
        if (extrasArr.length) metaData.push({ key: 'Extras', value: extrasArr.join(', ') });
        if (i.note) metaData.push({ key: 'Note', value: i.note });
        if (i.bundleName) metaData.push({ key: 'Formule', value: i.bundleName });

        const item = {
          name: i.name, quantity: i.qty, price: i.price, subtotal: lineTotal, total: lineTotal,
          skip_oven: false,
          menu_tier: i.menuTier || '',
          size: i.size || '', crust: i.crust || '', base: i.base || '',
          cooking: i.cooking || '',
          menu_side: i.menuSide || '',
          menu_drink: i.menuDrink || '',
          flavor: i.flavor || '',
          chantilly: i.chantilly || '',
          removals: removalsArr, extras: extrasArr, note: i.note || '',
          included_sauce: i.includedSauce || '', bundle_name: i.bundleName || '',
          meta_data: metaData
        };
        if (hasValidPid) item.product_id = pid;
        return item;
      });

      const scheduledSlot = document.getElementById('kiosk-slot-select')?.value || '';
      const loyPhone = (document.getElementById('kiosk-loyalty-phone')?.value || '').trim();
      const isCashCounter = selectedPaymentMethod === 'cod' || selectedPaymentMethod === 'cash';
      const payload = {
        source: 'kiosk',
        lifecycle_status: isCashCounter ? 'AWAITING_PAYMENT' : 'NEW',
        payment_method: isCashCounter ? 'cash' : 'card',
        payment_status: isCashCounter ? 'unpaid' : 'paid',
        set_paid: !isCashCounter,
        payment_method_title: selectedPaymentTitle || (isCashCounter ? 'Espèces / Comptoir' : 'Carte Bancaire (TPE)'),
        scheduled_slot: scheduledSlot,
        promo_code: kioskPromo.code || '',
        loyalty_phone: loyPhone,
        loyalty_redeem: Boolean(kioskLoyalty.can_redeem && kioskLoyalty.redeem),
        status: "processing",
        customer_note: (window.PH_KIOSK_NAME ? `[${window.PH_KIOSK_NAME}] ` : '') + (isCashCounter ? 'Règlement à encaisser au comptoir' : 'Payé sur Borne (TPE)'),
        billing: { first_name: window.PH_KIOSK_NAME || "Borne", last_name: `[${orderType}]`, phone: loyPhone },
        line_items: lineItems
      };

      if (pricing.menuDiscount > 0) {
        payload.fee_lines = [{ name: pricing.discountLabel, total: (-pricing.menuDiscount).toFixed(2) }];
      }

      try {
        const res = await fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          console.error('Erreur API commande:', res.status, errBody);
          throw new Error(errBody.error || 'Erreur API WooCommerce');
        }
        const createdOrder = await res.json();
        if (typeof confetti === 'function') confetti({ particleCount: 90, spread: 70, origin: { y: 0.6 }, useWorker: false });

        if (createdOrder && createdOrder.id) renderOrderQrCode(createdOrder.id);

        let secLeft = 15;
        const cntEl = document.getElementById('confirm-countdown');
        if (cntEl) cntEl.innerText = String(secLeft);
        if (confirmCountdownInterval) clearInterval(confirmCountdownInterval);
        confirmCountdownInterval = setInterval(() => {
          secLeft -= 1;
          if (cntEl) cntEl.innerText = String(Math.max(0, secLeft));
          if (secLeft <= 0) resetAfterPayment();
        }, 1000);
        paymentResetTimer = setTimeout(() => { resetAfterPayment(); }, 15000);
      } catch(e) {
        document.getElementById('modal-payment').classList.replace('flex', 'hidden');
        isProcessingOrder = false;
        openCartDrawer();
        showCartNetworkError(`ERREUR SERVEUR : ${e?.message || 'CONNEXION PERDUE'}. VOTRE PANIER EST CONSERVÉ — RÉESSAYEZ.`);
        resetInactivityTimer();
      }
    }

    function retrySubmitOrder() {
      clearCartNetworkError();
      if (!validateCartReadyForCheckout()) return;
      startPaymentFlow(selectedPaymentMethod, selectedPaymentTitle);
    }

    socket.on('store_status_changed', (payload) => {
      const existing = document.getElementById('panic-overlay');
      if (payload.status === 'paused') {
        if (!existing) {
          const overlay = document.createElement('div');
          overlay.id = 'panic-overlay';
          overlay.className = 'fixed inset-0 bg-[#141414] z-[9999] flex flex-col items-center justify-center text-[#FFFFFF] text-center p-6 select-none';
          overlay.innerHTML = `
            <span class="bg-[#D62828] text-[#FFFFFF] px-4 py-1.5 rounded-full text-xs font-bold uppercase mb-5">Arrêt temporaire</span>
            <h2 class="font-display text-4xl sm:text-6xl font-black text-[#FFFFFF] mb-3">Service momentanément en pause</h2>
            <p class="text-[#9CA3AF] font-medium text-sm max-w-md mb-6">La cuisine finalise les commandes en cours. La borne reprendra automatiquement.</p>
          `;
          document.body.appendChild(overlay);
        }
      } else if (existing) {
        existing.remove();
      }
    });

    socket.on('catalog_stock_updated', (payload) => {
      if (!payload || !payload.product_id) return;
      const targetId = parseInt(payload.product_id, 10);
      const newStatus = payload.stock_status || 'outofstock';
      let updated = false;
      catalog = catalog.map((p) => {
        if (parseInt(p.id, 10) === targetId) { updated = true; return { ...p, stock_status: newStatus }; }
        return p;
      });
      if (currentCustomProd && parseInt(currentCustomProd.id, 10) === targetId && newStatus === 'outofstock') closeCustomModal();
      if (kwiz && kwiz.prod && parseInt(kwiz.prod.id, 10) === targetId && newStatus === 'outofstock') closeKioskWiz();
      if (updated) {
        renderCatalogUI();
        renderCart();
        if (newStatus === 'outofstock' && cart.some(i => Number(i.productId) === targetId)) {
          openCartDrawer();
          showCartInlineError('UN PRODUIT DE VOTRE PANIER VIENT DE PASSER EN RUPTURE (Ruptures de stock). RETIREZ-LE POUR CONTINUER.');
        }
      }
      else loadCatalog();
    });

    // Enterprise v4.0 Kiosk State (Service/Slots, Promo, Loyalty)
    let kioskPromo = { code: '', discount: 0, labels: [] };
    let kioskLoyalty = { phone: '', points: 0, can_redeem: false, redeem: false, reward_value: 5 };

    async function loadKioskService() {
      try {
        const res = await fetch('/api/service/slots');
        if (!res.ok) return;
        applyKioskService(await res.json());
      } catch (e) {}
    }

    function applyKioskService(svc) {
      if (!svc) return;
      const mins = svc.prep_time_minutes || 20;
      const badge = document.getElementById('kiosk-eta-badge');
      if (badge) badge.textContent = svc.orders_paused ? '● Fermé' : `⏱ Prêt dans ~${mins} min`;
      const attEta = document.getElementById('attract-eta-pill');
      if (attEta) {
        if (svc.orders_paused) {
          attEta.classList.remove('hidden');
          attEta.textContent = 'Pause cuisine temporaire';
        } else {
          attEta.classList.add('hidden');
          attEta.textContent = '';
        }
      }
      const svcEta = document.getElementById('svc-screen-eta');
      if (svcEta) svcEta.textContent = svc.orders_paused ? '● Fermé' : `⏱ ~${mins} min`;

      const sel = document.getElementById('kiosk-slot-select');
      const pSel = document.getElementById('pay-slot-select');
      if (sel && Array.isArray(svc.slots)) {
        const optsHtml = `<option value="">⚡ Dès que possible (~${mins} min)</option>`
          + svc.slots.filter(s => s.available).map(s => `<option value="${escapeHtml(s.label)}">⏰ ${escapeHtml(s.label)} (${s.remaining} pl.)</option>`).join('');
        sel.innerHTML = optsHtml;
        if (pSel) pSel.innerHTML = optsHtml;
      }
    }

    async function kioskApplyPromo() {
      const code = (document.getElementById('kiosk-promo-input')?.value || '').trim().toUpperCase();
      const fb = document.getElementById('kiosk-promo-loy-fb');
      const pFb = document.getElementById('pay-promo-loy-fb');
      const perk = document.getElementById('pay-perk-pill');
      const sub = cart.reduce((s, i) => s + i.price * i.qty, 0);
      try {
        const res = await fetch('/api/promos/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, subtotal: sub })
        });
        const data = await res.json();
        const html = (!res.ok || !data.valid)
          ? `<span class="text-[#D62828]">${escapeHtml(data.error || 'Code promo invalide')}</span>`
          : `<span class="text-[#16A34A]">✓ ${escapeHtml(data.labels.join(' • ') || 'Promo appliquée')}</span>`;
        if (!res.ok || !data.valid) {
          kioskPromo = { code: '', discount: 0, labels: [] };
          if (perk) perk.textContent = '';
        } else {
          kioskPromo = { code: data.code || '', discount: data.total_discount || 0, labels: data.labels || [] };
          if (perk) perk.textContent = `✓ -${fmtEurKiosk(kioskPromo.discount)}`;
        }
        [fb, pFb].forEach(el => { if (el) { el.classList.remove('hidden'); el.innerHTML = html; } });
        renderCart();
      } catch (e) {}
    }

    async function kioskCheckLoyalty() {
      const phone = (document.getElementById('kiosk-loyalty-phone')?.value || '').trim();
      const fb = document.getElementById('kiosk-promo-loy-fb');
      const pFb = document.getElementById('pay-promo-loy-fb');
      const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/i.test(phone);
      const isCode = /^[A-Z0-9\-]{4,10}$/i.test(phone);
      if (!isEmail && !isCode && phone.replace(/\D/g, '').length < 8) {
        const errHtml = '<span class="text-[#D62828]">Saisissez un numéro, email ou code fidélité valide.</span>';
        [fb, pFb].forEach(el => { if (el) { el.classList.remove('hidden'); el.innerHTML = errHtml; } });
        return;
      }
      try {
        const res = await fetch('/api/loyalty/' + encodeURIComponent(phone));
        const data = await res.json();
        if (!res.ok) {
          const errHtml = `<span class="text-[#D62828]">${escapeHtml(data.error || 'Erreur')}</span>`;
          [fb, pFb].forEach(el => { if (el) { el.classList.remove('hidden'); el.innerHTML = errHtml; } });
          return;
        }
        kioskLoyalty = { phone: data.phone, points: data.points, can_redeem: data.can_redeem, redeem: false, reward_value: data.reward_value_eur || 5 };
        const okHtml = `<span class="text-[#1A1A1A]">🎁 Solde : <strong>${data.points} pts</strong></span>`
          + (data.can_redeem ? `<button type="button" data-kiosk-act="toggle-loyalty" data-reward="${escapeHtml(String(data.reward_value_eur))}" class="px-2.5 py-1 rounded-lg bg-[#16A34A] text-[#FFFFFF] text-[11px] font-extrabold">Utiliser -${data.reward_value_eur}€</button>` : `<span class="text-[#334155]">(${data.points_missing} pts restants)</span>`);
        [fb, pFb].forEach(el => { if (el) { el.classList.remove('hidden'); el.innerHTML = okHtml; } });
        renderCart();
      } catch (e) {}
    }

    function applyKioskModularConfig(cfg) {
      if (!cfg || typeof cfg !== 'object') return;
      const m = cfg.modules || cfg;
      const counterBtn = document.getElementById('kiosk-pay-counter-btn');
      if (counterBtn && typeof m.kioskAllowCounterPayment === 'boolean') {
        counterBtn.classList.toggle('hidden', !m.kioskAllowCounterPayment);
      }
      if (typeof m.kioskEnableUpsell === 'boolean') {
        window.__PH_KIOSK_UPSELL_ENABLED__ = m.kioskEnableUpsell;
      }
      if (typeof m.kioskEnableWelcomeLoyaltyPrompt === 'boolean') {
        window.__PH_KIOSK_WELCOME_LOYALTY__ = m.kioskEnableWelcomeLoyaltyPrompt;
      }
      window.__PH_KIOSK_LOYALTY_MODES__ = {
        phone: m.kioskLoyaltyAuthPhone !== false,
        code: m.kioskLoyaltyAuthCode !== false,
        email: m.kioskLoyaltyAuthEmail !== false,
        qr: m.kioskLoyaltyAuthQr !== false
      };
      syncCornerLoyaltyVisibility(false);
      const showPromoOrSlot = (m.kioskEnablePromoCode === true) || (m.kioskEnableSlotPicker === true);
      ['kiosk-slot-promo-row', 'pay-slot-promo-row'].forEach(id => {
        const row = document.getElementById(id);
        if (row) {
          row.classList.toggle('hidden', !showPromoOrSlot);
          row.classList.toggle('grid', showPromoOrSlot);
        }
      });
      if (typeof m.kioskWelcomeHeadline === 'string' && m.kioskWelcomeHeadline.trim()) {
        const hl = document.getElementById('kiosk-attract-headline');
        if (hl) hl.textContent = m.kioskWelcomeHeadline.trim();
      }
      if (typeof m.kioskShowAttractScreen === 'boolean') {
        window.__PH_KIOSK_SHOW_ATTRACT__ = m.kioskShowAttractScreen;
        if (!m.kioskShowAttractScreen && isSplashVisible()) {
          openServiceModeScreen();
        }
      }
    }
    window.addEventListener('pizza-hub:config', (e) => applyKioskModularConfig(e.detail));
    if (window.__PH_TENANT_CONFIG__) applyKioskModularConfig(window.__PH_TENANT_CONFIG__);

    socket.on('service_status_updated', (svc) => { applyKioskService(svc); });
    window.addEventListener('resize', () => moveCategoryActivePill(activeCategory));

    startAttractCarousel();
    loadKioskService();
    loadCatalog();
  

// === Délégation d'événements CSP stricte (0 attribut HTML on*=) ===
document.addEventListener('change', (e) => {
  const ch = e.target.closest('[data-kiosk-change]');
  if (!ch) return;
  if (ch.dataset.kioskChange === 'sync-pay-slot') {
    syncPaySlotToDrawer(ch.value);
  }
});

document.addEventListener('input', (e) => {
  const inp = e.target.closest('[data-kiosk-input]');
  if (!inp) return;
  const kind = inp.dataset.kioskInput;
  if (kind === 'kwiz-note' && kwiz) kwiz.note = inp.value;
  else if (kind === 'custom-note' && customState) customState.note = inp.value;
});

document.addEventListener('click', (e) => {
  const bd = e.target.closest('[data-kiosk-backdrop]');
  if (bd && e.target === bd) {
    const b = bd.dataset.kioskBackdrop;
    if (b === 'confirm') closeConfirmModal();
    else if (b === 'kwiz') closeKioskWiz();
    else if (b === 'drawer') closeCartDrawer();
    else if (b === 'side') closeSideModal();
    else if (b === 'panuozzo') closePanuozzoModal();
    else if (b === 'milkshake') closeMilkshakeModal();
    else if (b === 'paymethod') closePaymentMethodModal();
    return;
  }
  const el = e.target.closest('[data-kiosk-act]');
  if (!el) return;
  if (el.dataset.stop === '1') e.stopPropagation();
  const act = el.dataset.kioskAct;
  const val = el.dataset.val || '';
  if (act === 'open-service-mode') openServiceModeScreen();
  else if (act === 'toggle-pmr') togglePmrMode();
  else if (act === 'dismiss-inactivity') dismissInactivityModal();
  else if (act === 'close-confirm') closeConfirmModal();
  else if (act === 'show-splash') showSplashScreen();
  else if (act === 'pick-service-anim') pickServiceModeAnimated(val, el);
  else if (act === 'req-back-splash') requestBackToSplash();
  else if (act === 'select-type') selectType(val);
  else if (act === 'set-cat') setCategoryFilter(val);
  else if (act === 'toggle-tag') toggleTagFilter(val);
  else if (act === 'open-drawer') openCartDrawer();
  else if (act === 'drawer-solo-builder') { closeCartDrawer(); openMenuSoloBuilder(false); }
  else if (act === 'close-drawer') closeCartDrawer();
  else if (act === 'checkout-attempt') handleCheckoutAttempt();
  else if (act === 'kwiz-prev') kioskWizPrev();
  else if (act === 'kwiz-next') kioskWizNext();
  else if (act === 'close-kwiz') closeKioskWiz();
  else if (act === 'req-clear-cart') requestClearCart();
  else if (act === 'retry-submit') retrySubmitOrder();
  else if (act === 'clear-net-err') clearCartNetworkError();
  else if (act === 'apply-promo') kioskApplyPromo();
  else if (act === 'check-loyalty') kioskCheckLoyalty();
  else if (act === 'close-custom') closeCustomModal();
  else if (act === 'custom-prev') customPrevStep();
  else if (act === 'custom-next') customNextStep();
  else if (act === 'close-side') closeSideModal();
  else if (act === 'confirm-side') confirmSideSelection();
  else if (act === 'close-panuozzo') closePanuozzoModal();
  else if (act === 'confirm-panuozzo') confirmPanuozzoSelection();
  else if (act === 'close-milkshake') closeMilkshakeModal();
  else if (act === 'confirm-milkshake') confirmMilkshakeSelection();
  else if (act === 'close-formula') closeFormulaModal();
  else if (act === 'formula-prev') formulaPrevStep();
  else if (act === 'formula-next') formulaNextStep();
  else if (act === 'upsell-solo-builder') { closeUpsellModal(); openMenuSoloBuilder(false); }
  else if (act === 'close-upsell') closeUpsellModal();
  else if (act === 'go-payment') goToPayment();
  else if (act === 'start-pay') startPaymentFlow(el.dataset.method || '', el.dataset.title || '');
  else if (act === 'apply-promo-pay') kioskApplyPromoFromPayment();
  else if (act === 'check-loyalty-pay') kioskCheckLoyaltyFromPayment();
  else if (act === 'close-paymethod') closePaymentMethodModal();
  else if (act === 'print-receipt') printKioskReceipt();
  else if (act === 'reset-after-pay') resetAfterPayment();
  else if (act === 'product-click') handleProductClick(Number(el.dataset.pid), el);
  else if (act === 'kwiz-inc-extra') kwizIncExtra(el.dataset.name || '', Number(el.dataset.price || 0), Number(el.dataset.delta || 0));
  else if (act === 'kwiz-pick-tier') kwizPickTierAuto(val);
  else if (act === 'kwiz-size') { if (kwiz) { kwiz.size = PIZZA_FORMATS[Number(el.dataset.idx)]; kwiz.dir = 'stay'; renderKioskWiz(); } }
  else if (act === 'kwiz-crust') { if (kwiz) { kwiz.crust = PIZZA_CRUSTS[Number(el.dataset.idx)]; kwiz.dir = 'stay'; renderKioskWiz(); } }
  else if (act === 'kwiz-base') { if (kwiz) { kwiz.base = PIZZA_BASES[Number(el.dataset.idx)]; kwiz.dir = 'stay'; renderKioskWiz(); } }
  else if (act === 'kwiz-removal') kwizToggleRemoval(val);
  else if (act === 'kwiz-cooking') { if (kwiz) { kwiz.cooking = val; kwiz.dir = 'stay'; kwizClearError(); renderKioskWiz(); } }
  else if (act === 'kwiz-dish-sauce-clr') { if (kwiz) { kwiz.dishSauce = val; kwiz.dir = 'stay'; kwizClearError(); renderKioskWiz(); } }
  else if (act === 'kwiz-dish-sauce') { if (kwiz) { kwiz.dishSauce = val; kwiz.dir = 'stay'; renderKioskWiz(); } }
  else if (act === 'kwiz-burger-sauce') kwizToggleBurgerSauce(val);
  else if (act === 'kwiz-inc-sauce') kwizToggleIncludedSauce(val);
  else if (act === 'kwiz-inc-ex-sauce') kwizIncExtraSauce(el.dataset.name || '', Number(el.dataset.delta || 0));
  else if (act === 'kwiz-flavor') { if (kwiz) { kwiz.flavor = val; kwiz.dir = 'stay'; kwizClearError(); renderKioskWiz(); } }
  else if (act === 'kwiz-chantilly') { if (kwiz) { kwiz.chantilly = val; kwiz.dir = 'stay'; renderKioskWiz(); } }
  else if (act === 'kwiz-pick-side') kwizPickSideAuto(Number(el.dataset.idx));
  else if (act === 'kwiz-pick-drink') kwizPickDrinkAuto(Number(el.dataset.id));
  else if (act === 'jump-custom-step') jumpCustomStep(Number(el.dataset.idx));
  else if (act === 'pick-custom-menu') pickCustomMenuMode(val === 'true');
  else if (act === 'pick-custom-drink') pickCustomSoloDrink(Number(el.dataset.id));
  else if (act === 'pick-custom-dessert') pickCustomSoloDessert(Number(el.dataset.id));
  else if (act === 'pick-size') pickSize(val);
  else if (act === 'pick-crust') pickCrust(val);
  else if (act === 'pick-base') pickBase(val);
  else if (act === 'toggle-removal') toggleRemoval(val);
  else if (act === 'toggle-extra') toggleExtra(el.dataset.name || '', Number(el.dataset.price || 0));
  else if (act === 'toggle-custom-sauce') toggleCustomExtraSauce(el.dataset.name || '', Number(el.dataset.price || 0));
  else if (act === 'toggle-qnote') toggleQuickNote(val);
  else if (act === 'pick-side-sauce') pickSideIncludedSauce(val);
  else if (act === 'toggle-side-ex-sauce') toggleSideExtraSauce(el.dataset.name || '', Number(el.dataset.price || 0));
  else if (act === 'pan-sauce') { if (panState) { panState.sauce = (panState.sauce === val ? '' : val); clearInlineError('pan-group-sauce'); renderPanuozzoModalOptions(); } }
  else if (act === 'pan-removal') togglePanRemoval(val);
  else if (act === 'pan-extra') togglePanExtra(el.dataset.name || '', Number(el.dataset.price || 0));
  else if (act === 'ms-flavor') { if (msState) { msState.flavor = (msState.flavor === val ? '' : val); clearInlineError('ms-group-flavor'); renderMilkshakeModalOptions(); } }
  else if (act === 'ms-chantilly') { if (msState) { msState.chantilly = val; renderMilkshakeModalOptions(); } }
  else if (act === 'jump-formula') jumpFormulaStep(Number(el.dataset.idx));
  else if (act === 'formula-pizza-slot') selectFormulaPizzaSlot(Number(el.dataset.idx));
  else if (act === 'formula-cfg-pizza') configurePizzaForFormulaSlot(Number(el.dataset.slot), Number(el.dataset.pid));
  else if (act === 'formula-side-slot') setFormulaSideSlot(Number(el.dataset.idx));
  else if (act === 'formula-pick-side') pickFormulaSide(Number(el.dataset.id));
  else if (act === 'formula-side-sauce') pickFormulaSideSauce(val);
  else if (act === 'formula-drink-slot') setFormulaDrinkSlot(Number(el.dataset.idx));
  else if (act === 'formula-pick-drink') pickFormulaDrink(Number(el.dataset.id));
  else if (act === 'formula-pick-dessert') pickFormulaDessert(Number(el.dataset.id));
  else if (act === 'drawer-upsell') addKioskDrawerUpsell(Number(el.dataset.pid), el);
  else if (act === 'remove-row') removeCartRow(el.dataset.row || '');
  else if (act === 'update-qty') updateCartQty(el.dataset.row || '', Number(el.dataset.delta || 0));
  else if (act === 'dup-row') duplicateCartRow(el.dataset.row || '');
  else if (act === 'browse-menu') { clearCartInlineError(); closeCartDrawer(); }
  else if (act === 'add-upsell') addUpsellById(Number(el.dataset.pid), el);
  else if (act === 'toggle-loyalty') {
    kioskLoyalty.redeem = !kioskLoyalty.redeem;
    renderCart();
    const rw = el.dataset.reward || '';
    el.textContent = kioskLoyalty.redeem ? ('✓ -' + rw + '€ actif') : ('Utiliser -' + rw + '€');
  }
});
