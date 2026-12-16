
        const POS_PARAMS = new URLSearchParams(window.location.search);
        const POS_REGISTER_NAME = (POS_PARAMS.get('pos_name') || '').trim();
        const POS_PRINT_BRIDGE_BASE = (function () {
          const raw = (POS_PARAMS.get('bridge') || '').trim().replace(/\/+$/, '');
          if (/^http:\/\/(127\.0\.0\.1|localhost|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3})(:\d{2,5})?$/i.test(raw)) {
            return raw;
          }
          return 'http://127.0.0.1:9100';
        })();
        window.PH_POS_NAME = POS_REGISTER_NAME;
        if (POS_REGISTER_NAME) {
          document.title = POS_REGISTER_NAME + ' — Caisse POS';
          window.addEventListener('DOMContentLoaded', () => {
            const host = document.getElementById('pos-printer-pill')?.parentElement || document.querySelector('header');
            if (host && !document.getElementById('pos-register-badge')) {
              const b = document.createElement('span');
              b.id = 'pos-register-badge';
              b.textContent = POS_REGISTER_NAME;
              b.style.cssText = 'padding:5px 10px;border-radius:10px;background:#1C1917;color:#FFFFFF;font-size:11px;font-weight:700;white-space:nowrap;';
              host.prepend(b);
            }
          });
        }

        (function initPrinterBridgeMonitor() {
          window.checkPosPrinterBridge = async function (manual) {
            const dot = document.getElementById('pos-printer-dot');
            const lbl = document.getElementById('pos-printer-label');
            const pill = document.getElementById('pos-printer-pill');
            if (!dot || !lbl || !pill) return;
            try {
              const ctrl = new AbortController();
              const t = setTimeout(() => ctrl.abort(), 1400);
              const res = await fetch(POS_PRINT_BRIDGE_BASE + '/health', { signal: ctrl.signal });
              clearTimeout(t);
              if (res.ok) {
                const d = await res.json().catch(() => ({}));
                dot.className = 'w-2 h-2 rounded-full bg-[#16A34A] inline-block';
                lbl.textContent = '80mm : Prête';
                pill.title = 'Print Bridge v' + (d.version || '5') + ' actif (' + (d.default_printer || '9100') + ')';
                pill.className = 'pos-subsurface bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 cursor-pointer';
                return;
              }
            } catch (e) {}
            dot.className = 'w-2 h-2 rounded-full bg-[#94A3B8] inline-block';
            lbl.textContent = '80mm : Navigateur';
            pill.className = 'pos-subsurface bg-[#F8FAFC] text-[#64748B] border border-[#E2E8F0] px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 cursor-pointer';
          };
          setTimeout(() => window.checkPosPrinterBridge(false), 1500);
          setInterval(() => window.checkPosPrinterBridge(false), 30000);
        })();
      


    const POS_TENANT_ID = new URLSearchParams(window.location.search).get('tenant') || window.PH_TENANT_ID || 'default';
    const socket = io({ query: { tenant: POS_TENANT_ID, module: 'pos' }, transports: ['websocket', 'polling'] });
    window.__phSocket = socket;
    if (window.pizzaHubBindBrandingSocket) window.pizzaHubBindBrandingSocket(socket);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }

    let catalog = [];
    let cart = [];
    let activeCat = 'favorites';
    let orderType = 'Sur Place';
    let payMethod = 'kiosk_nfc';
    let cashRaw = '';
    let isSubmitting = false;
    let varProd = null;
    let editingCartIdx = -1;
    let selectedCartIdx = -1;
    let paymentSplits = [];
    let varOpt = { size: 'Solo (31cm)', sizeExtra: 0, crust: 'Classique 48h', crustExtra: 0 };

    // Enterprise v4.0 POS State (Promos, Loyalty, Manual Discount, Print Bridge)
    let posPromo = { code: '', discount: 0, labels: [] };
    let posLoyalty = { phone: '', points: 0, can_redeem: false, redeem: false, reward_value: 5 };
    let manualDiscountPct = 0;
    let manualDiscountType = ''; // 'pct' | 'eur' | ''
    let manualDiscountVal = 0;
    let activeTableTarget = null; // { id, table_number, order_id } lorsqu'on ajoute des articles à une table ouverte
    let lastReceiptTicket = null;
    let lastHighlightedIdx = -1;
    let posSuccessTimer = null;

    const POS_CAT_META = {
      'favorites':       { label: '⭐ Favoris',         color: '#111827', soft: '#F3F4F6', short: 'FAVORI' },
      'menus-box':       { label: '🎁 Menus & Box',     color: '#D97706', soft: '#FEF3C7', short: 'MENU' },
      'pizzas':          { label: '🍕 Pizzas',          color: '#DC2626', soft: '#FEE2E2', short: 'PIZZA' },
      'burgers-smash':   { label: '🍔 Burgers Smash',   color: '#EA580C', soft: '#FFEDD5', short: 'BURGER' },
      'sides-entrees':   { label: '🍟 Sides & Entrées', color: '#CA8A04', soft: '#FEF9C3', short: 'SIDE' },
      'sides-tapas':     { label: '🍟 Sides & Entrées', color: '#CA8A04', soft: '#FEF9C3', short: 'SIDE' },
      'desserts':        { label: '🍨 Desserts',        color: '#DB2777', soft: '#FCE7F3', short: 'DESSERT' },
      'boissons':        { label: '🥤 Boissons',        color: '#0284C7', soft: '#E0F2FE', short: 'BOISSON' },
      'panuozzos-wraps': { label: '🥖 Panuozzos',       color: '#0D9488', soft: '#CCFBF1', short: 'WRAP' },
      'bistrot-bowls':   { label: '🍝 Bistrot',         color: '#4F46E5', soft: '#E0E7FF', short: 'BISTROT' },
      'sauces':          { label: '🌶️ Sauces',          color: '#16A34A', soft: '#DCFCE7', short: 'SAUCE' }
    };

    function getProductCatMeta(prod) {
      const slugs = (prod && Array.isArray(prod.categories)) ? prod.categories.map(c => c.slug) : [];
      for (const key of Object.keys(POS_CAT_META)) {
        if (key !== 'favorites' && slugs.includes(key)) return { slug: key, ...POS_CAT_META[key] };
      }
      return { slug: 'pizzas', ...POS_CAT_META.pizzas };
    }

    function showPosSuccessBanner(orderId, subText) {
      const banner = document.getElementById('pos-success-banner');
      const titleEl = document.getElementById('pos-success-title');
      const subEl = document.getElementById('pos-success-sub');
      if (!banner) return;
      if (titleEl) titleEl.textContent = `Commande #${orderId} envoyée en cuisine`;
      if (subEl) subEl.textContent = subText || 'Ticket transmis au KDS en direct';
      banner.classList.remove('hidden', 'ph-pos-banner-in');
      void banner.offsetWidth;
      banner.classList.add('ph-pos-banner-in');
      if (posSuccessTimer) clearTimeout(posSuccessTimer);
      posSuccessTimer = setTimeout(() => banner.classList.add('hidden'), 12000);
    }
    const __posDec = document.createElement('textarea');
    function decodeEnt(s) { __posDec.innerHTML = String(s || ''); return __posDec.value; }

    // Accès direct POS sans verrouillage PIN (remise, annulation et Clôture de caisse en 1 clic)
    let activeStaff = { name: 'Caisse POS', role: 'manager' };
    function requestManagerAction(action) {
      executeManagerAction(action, activeStaff);
    }
    function executeManagerAction(action, mgr) {
      if (action === 'manual_discount') {
        manualDiscountPct = manualDiscountPct === 10 ? 0 : 10;
        renderCart();
        showFeedback(manualDiscountPct ? 'Remise -10 % appliquée.' : 'Remise manuelle retirée.', 'ok');
      } else if (action === 'cancel_ticket') {
        cart = [];
        manualDiscountPct = 0;
        posPromo = { code: '', discount: 0, labels: [] };
        posLoyalty.redeem = false;
        selectedCartIdx = -1;
        paymentSplits = [];
        updateSplitSummaryBar();
        renderCart();
        showFeedback('Ticket annulé.', 'warn');
      } else if (action === 'z_close') {
        openDailyZModal(mgr);
      }
    }

    async function posApplyPromo() {
      const code = (document.getElementById('pos-promo-input')?.value || '').trim().toUpperCase();
      const sub = cartSubtotal();
      try {
        const res = await fetch('/api/promos/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code, subtotal: sub })
        });
        const data = await res.json();
        if (!res.ok || !data.valid) {
          showFeedback(data.error || 'Code promo invalide.', 'error');
          posPromo = { code: '', discount: 0, labels: [] };
        } else {
          posPromo = { code: data.code || '', discount: data.total_discount || 0, labels: data.labels || [] };
          showFeedback(data.labels.length ? `Promo appliquée : ${data.labels.join(' + ')}` : 'Règles promo vérifiées.', 'ok');
        }
        renderCart();
      } catch (e) {
        showFeedback('Erreur validation code promo.', 'error');
      }
    }

    async function posCheckLoyalty() {
      const phone = (document.getElementById('pos-loyalty-phone')?.value || '').trim();
      if (phone.replace(/\D/g, '').length < 8) { showFeedback('Saisissez un numéro de téléphone valide.', 'warn'); return; }
      try {
        const res = await fetch('/api/loyalty/' + encodeURIComponent(phone));
        const data = await res.json();
        if (!res.ok) { showFeedback(data.error || 'Numéro invalide.', 'error'); return; }
        posLoyalty = {
          phone: data.phone,
          points: data.points,
          can_redeem: data.can_redeem,
          redeem: false,
          reward_value: data.reward_value_eur || 5
        };
        showFeedback(`Fidélité ${data.phone} : ${data.points} pts` + (data.can_redeem ? ` — Récompense -${data.reward_value_eur} € disponible !` : ` (${data.points_missing} pts restants)`), 'ok');
        renderCart();
      } catch (e) { showFeedback('Erreur fidélité.', 'error'); }
    }

    function posToggleLoyaltyRedeem() {
      if (!posLoyalty.can_redeem) return;
      posLoyalty.redeem = !posLoyalty.redeem;
      renderCart();
    }

    function esc(s) {
      return String(s || '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
    }

    function tickClock() {
      const el = document.getElementById('pos-clock');
      if (el) el.textContent = new Date().toLocaleTimeString('fr-FR');
    }
    tickClock();
    setInterval(tickClock, 1000);

    let globalToastTimer = null;
    function showFeedback(msg, tone) {
      const box = document.getElementById('pos-feedback');
      if (box) {
        box.className = 'mx-3.5 mt-2.5 px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-between gap-2 shrink-0 '
          + (tone === 'error' ? 'bg-[#FEF2F2] text-[#991B1B]' : (tone === 'warn' ? 'bg-[#FEF3C7] text-[#92400E]' : 'bg-[#ECFDF5] text-[#065F46]'));
        box.innerHTML = `<span>${esc(msg)}</span><button type="button" data-pos-act="hide-el" data-target="pos-feedback" class="font-black">&times;</button>`;
        box.classList.remove('hidden');
      }
      const toast = document.getElementById('pos-global-toast');
      if (toast) {
        toast.className = 'fixed bottom-4 right-4 z-[999] max-w-md rounded-2xl px-4 py-3 shadow-2xl border-2 text-xs font-extrabold flex items-center justify-between gap-3 '
          + (tone === 'error'
            ? 'bg-[#FEF2F2] border-[#DC2626] text-[#991B1B]'
            : (tone === 'warn'
              ? 'bg-[#FFFBEB] border-[#D97706] text-[#92400E]'
              : 'bg-[#ECFDF5] border-[#16A34A] text-[#065F46]'));
        toast.innerHTML = `<span>${esc(msg)}</span><button type="button" data-pos-act="hide-el" data-target="pos-global-toast" class="font-black text-base leading-none">&times;</button>`;
        toast.classList.remove('hidden');
        if (globalToastTimer) clearTimeout(globalToastTimer);
        globalToastTimer = setTimeout(() => toast.classList.add('hidden'), tone === 'error' ? 7000 : 4200);
      }
    }

    function setOrderType(type) {
      orderType = type;
      const btns = [
        ['Sur Place', document.getElementById('pos-mode-dine')],
        ['À Emporter', document.getElementById('pos-mode-take')],
        ['Livraison', document.getElementById('pos-mode-delivery')]
      ];
      btns.forEach(([k, el]) => {
        if (!el) return;
        el.className = k === type
          ? 'py-2 rounded-xl font-bold text-xs bg-brand text-[#FFFFFF]'
          : 'pos-subsurface py-2 rounded-xl font-bold text-xs bg-[#F7F7F8] text-[#6B7280]';
      });
      const delBox = document.getElementById('pos-delivery-box');
      if (delBox) delBox.classList.toggle('hidden', type !== 'Livraison');
      if (typeof renderCart === 'function') renderCart();
    }

    function selectPayMethod(method) {
      if (method === 'ticket_resto') {
        openProPayModal({ mode: 'cart', tab: 'pay', initialMethod: 'ticket_resto' });
        return;
      }
      payMethod = method;
      const cb = document.getElementById('pay-btn-card');
      const cash = document.getElementById('pay-btn-cash');
      const tr = document.getElementById('pay-btn-tr');
      const box = document.getElementById('pos-cash-box');
      const activeCls = 'py-2.5 px-1 rounded-xl font-extrabold text-[11px] border-2 border-brand bg-[#FEF2F2] text-brand';
      const idleCls = 'pos-subsurface py-2.5 px-1 rounded-xl font-bold text-[11px] border-2 border-[#ECECEF] bg-[#F7F7F8] text-[#1A1A1A]';
      if (cb) cb.className = method === 'kiosk_nfc' ? activeCls : idleCls;
      if (cash) cash.className = method === 'cod' ? activeCls : idleCls;
      if (tr) tr.className = method === 'ticket_resto' ? activeCls : idleCls;
      if (box) box.classList.toggle('hidden', method !== 'cod');
      updateCashCalc();
    }

    function cartSubtotal() {
      return Math.round(cart.reduce((sum, i) => sum + (i.price * i.qty), 0) * 100) / 100;
    }

    function cartDiscountAmount() {
      const sub = cartSubtotal();
      let mgrDisc = 0;
      if (manualDiscountType === 'pct' && manualDiscountVal > 0) {
        mgrDisc = Math.round((sub * Math.min(100, manualDiscountVal) / 100) * 100) / 100;
      } else if (manualDiscountType === 'eur' && manualDiscountVal > 0) {
        mgrDisc = Math.min(sub, Math.round(manualDiscountVal * 100) / 100);
      } else if (manualDiscountPct > 0) {
        mgrDisc = Math.round((sub * manualDiscountPct / 100) * 100) / 100;
      }
      const loyDisc = (posLoyalty.can_redeem && posLoyalty.redeem) ? posLoyalty.reward_value : 0;
      return Math.min(sub, Math.round(((posPromo.discount || 0) + mgrDisc + loyDisc) * 100) / 100);
    }

    function cartTotal() {
      return Math.max(0, Math.round((cartSubtotal() - cartDiscountAmount()) * 100) / 100);
    }

    function appendCashKey(k) {
      if (k === '.' && cashRaw.includes('.')) return;
      if (cashRaw.length > 7) return;
      cashRaw += k;
      updateCashCalc();
    }
    function backspaceCash() { cashRaw = cashRaw.slice(0, -1); updateCashCalc(); }
    function clearCashInput() { cashRaw = ''; updateCashCalc(); }
    function setCashQuick(val) {
      const total = cartTotal();
      if (val === 'exact') cashRaw = total.toFixed(2);
      else cashRaw = String(val);
      updateCashCalc();
    }

    function updateCashCalc() {
      const total = cartTotal();
      const given = parseFloat(cashRaw || '0') || 0;
      const diff = given - total;
      const fmtEur = v => Number(v || 0).toFixed(2).replace('.', ',') + ' €';
      document.getElementById('pos-cash-given').textContent = fmtEur(given);
      const ch = document.getElementById('pos-cash-change');
      const panel = document.getElementById('pos-cash-change-panel');
      const lbl = document.getElementById('pos-cash-change-label');
      if (given > 0 && diff < -0.005) {
        ch.textContent = '-' + fmtEur(Math.abs(diff));
        ch.className = 'font-display text-3xl sm:text-4xl font-black text-[#DC2626] leading-none';
        if (lbl) { lbl.textContent = 'MANQUE À ENCAISSER'; lbl.className = 'text-[10px] font-extrabold uppercase tracking-wider text-[#991B1B]'; }
        if (panel) panel.className = 'rounded-xl bg-[#FEF2F2] border-2 border-[#DC2626] px-3 py-2 flex items-center justify-between gap-2';
      } else {
        ch.textContent = fmtEur(Math.max(0, diff));
        ch.className = 'font-display text-3xl sm:text-4xl font-black text-[#15803D] leading-none';
        if (lbl) { lbl.textContent = given > 0 ? 'RENDU MONNAIE' : 'RENDU MONNAIE'; lbl.className = 'text-[10px] font-extrabold uppercase tracking-wider text-[#166534]'; }
        if (panel) panel.className = 'rounded-xl bg-[#DCFCE7] border-2 border-[#16A34A] px-3 py-2 flex items-center justify-between gap-2';
        if (given > 0 && window.PHMotion) window.PHMotion.bump(ch, 'ph-price-pop');
      }
    }

    function isSkipOven(prod) {
      if (!prod) return false;
      if (prod.skip_oven === true || prod.skip_oven === '1') return true;
      if (prod.skip_oven === false || prod.skip_oven === '0') return false;
      const cats = (prod.categories || []).map(c => c.slug);
      return cats.includes('boissons') || cats.includes('sauces') || cats.includes('desserts');
    }

    function hasProductOptions(prod) {
      if (!prod) return false;
      if (prod.options && typeof prod.options === 'object' && Object.keys(prod.options).length > 0) return true;
      if (Array.isArray(prod.variations) && prod.variations.length > 0) return true;
      if (prod.has_variations === true) return true;
      if (prod.variation_type && prod.variation_type !== 'simple') return true;
      const cats = (prod.categories || []).map(c => c.slug);
      return !isSkipOven(prod) && (cats.includes('pizzas') || cats.includes('burgers-smash') || cats.includes('menus-box') || cats.includes('panuozzos-wraps'));
    }

    function isConfigurableProduct(prod) {
      return hasProductOptions(prod);
    }

    function isPizzaProduct(prod) {
      return hasProductOptions(prod);
    }

    const POS_QUICK_KITCHEN_NOTES = [
      'Sans oignons',
      'Sans tomates',
      'Bien cuit',
      'Sauce à part'
    ];

    const POS_GROUP_LABELS = {
      taille: 'Taille Pizza',
      base: 'Base Pizza',
      supplements_pizza: 'Suppléments Pizza',
      format: 'Formule (Seul ou Menu)',
      sauces: 'Sauces au choix',
      supplements_burger: 'Suppléments Burger',
      burger: 'Burger au choix',
      pizza: 'Pizza au choix',
      pizza_1: '1ère Pizza (M - 31cm)',
      pizza_2: '2ème Pizza (M - 31cm)',
      pizza_3: '3ème Pizza (M - 31cm)',
      accompagnement: 'Accompagnement',
      boisson: 'Boisson fraîche',
      boisson_1: '1ère Boisson 33cl',
      boisson_2: '2ème Boisson 33cl',
      menu_accompagnement: 'Accompagnement du Menu',
      menu_boisson: 'Boisson 33cl du Menu',
      variation: 'Format / Variation'
    };

    let posModalState = null;

    function parseChoiceExtraPrice(choiceLabel) {
      const s = String(choiceLabel || '');
      const m = s.match(/\(\+\s*(\d+(?:[.,]\d+)?)\s*€\)/);
      if (!m) return 0;
      const val = parseFloat(m[1].replace(',', '.'));
      return Number.isFinite(val) && val > 0 ? Math.round(val * 100) / 100 : 0;
    }

    function stripChoicePriceSuffix(choiceLabel) {
      return String(choiceLabel || '').replace(/\s*\(\+\s*\d+(?:[.,]\d+)?\s*€\)/g, '').trim();
    }

    function getLiveDrinkChoicesForPos() {
      const drinks = catalog
        .filter(p => p.stock_status !== 'outofstock' && (p.categories || []).some(c => /boisson|drink/i.test(c.slug || c.name || '')))
        .map(p => p.name);
      return drinks.length > 0
        ? drinks
        : ['Coca-Cola 33cl', 'Coca-Cola Zéro 33cl', 'Oasis Tropical 33cl', 'Ice Tea Pêche 33cl', 'Eau Minérale 50cl'];
    }

    function getPosProductOptionSchema(prod) {
      if (!prod) return [];
      const groups = [];
      const rawOpts = (prod.options && typeof prod.options === 'object') ? prod.options : null;

      if (rawOpts && Object.keys(rawOpts).length > 0) {
        Object.entries(rawOpts).forEach(([key, cfg]) => {
          if (!cfg || !Array.isArray(cfg.choices) || cfg.choices.length === 0) return;
          const isReq = Boolean(cfg.required);
          const maxChoices = parseInt(cfg.max_choices || 0, 10) || (isReq ? 1 : cfg.choices.length);
          groups.push({
            key,
            label: POS_GROUP_LABELS[key] || key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
            required: isReq,
            multi: !isReq,
            maxChoices,
            defaultChoice: cfg.default || cfg.choices[0],
            choices: cfg.choices.map(ch => ({
              raw: String(ch),
              clean: stripChoicePriceSuffix(ch),
              extra: parseChoiceExtraPrice(ch)
            }))
          });
        });
      } else if (Array.isArray(prod.variations) && prod.variations.length > 0) {
        const baseP = parseFloat(prod.price || 0) || 0;
        const choices = prod.variations.map(v => {
          const vp = parseFloat(v.price ?? baseP) || baseP;
          const diff = Math.max(0, Math.round((vp - baseP) * 100) / 100);
          const attrStr = Array.isArray(v.attributes)
            ? v.attributes.map(a => a.option || a.value || '').filter(Boolean).join(' • ')
            : (v.name || v.sku || `Option #${v.id}`);
          const rawLbl = diff > 0 ? `${attrStr} (+${diff.toFixed(2).replace('.', ',')} €)` : attrStr;
          return { raw: rawLbl, clean: attrStr, extra: diff };
        });
        groups.push({
          key: 'variation',
          label: 'Format / Variation',
          required: true,
          multi: false,
          maxChoices: 1,
          defaultChoice: choices[0].raw,
          choices
        });
      } else {
        const cats = (prod.categories || []).map(c => c.slug);
        const nmLower = String(prod.name || '').toLowerCase();
        if (cats.includes('pizzas')) {
          const defBase = (nmLower.includes('chèvre') || nmLower.includes('chevre') || nmLower.includes('truff')) ? 'Crème fraîche' : 'Tomate';
          groups.push(
            {
              key: 'taille',
              label: 'Taille Pizza',
              required: true,
              multi: false,
              maxChoices: 1,
              defaultChoice: 'M - 31cm',
              choices: [
                { raw: 'M - 31cm', clean: 'M - 31cm', extra: 0 },
                { raw: 'L - 36cm (+3,00 €)', clean: 'L - 36cm', extra: 3 }
              ]
            },
            {
              key: 'base',
              label: 'Base Pizza',
              required: true,
              multi: false,
              maxChoices: 1,
              defaultChoice: defBase,
              choices: [
                { raw: 'Tomate', clean: 'Tomate', extra: 0 },
                { raw: 'Crème fraîche', clean: 'Crème fraîche', extra: 0 }
              ]
            },
            {
              key: 'supplements_pizza',
              label: 'Suppléments Pizza',
              required: false,
              multi: true,
              maxChoices: 6,
              defaultChoice: '',
              choices: [
                { raw: 'Burrata (+3,50 €)', clean: 'Burrata', extra: 3.5 },
                { raw: 'Roquette (+1,00 €)', clean: 'Roquette', extra: 1 },
                { raw: 'Œuf (+1,20 €)', clean: 'Œuf', extra: 1.2 },
                { raw: 'Champignons (+1,00 €)', clean: 'Champignons', extra: 1 },
                { raw: 'Olives (+1,00 €)', clean: 'Olives', extra: 1 },
                { raw: 'Gorgonzola (+1,80 €)', clean: 'Gorgonzola', extra: 1.8 }
              ]
            }
          );
        } else if (cats.includes('burgers-smash') || cats.includes('panuozzos-wraps')) {
          groups.push(
            {
              key: 'format',
              label: 'Formule (Seul ou Menu)',
              required: true,
              multi: false,
              maxChoices: 1,
              defaultChoice: 'Burger Seul',
              choices: [
                { raw: 'Burger Seul', clean: 'Burger Seul', extra: 0 },
                { raw: 'En Menu (+Frites & Boisson) (+3,50 €)', clean: 'En Menu (+Frites & Boisson)', extra: 3.5 }
              ]
            },
            {
              key: 'sauces',
              label: 'Sauces au choix',
              required: false,
              multi: true,
              maxChoices: 2,
              defaultChoice: '',
              choices: ['Ketchup', 'Mayo', 'Algérienne', 'Biggy', 'Samouraï'].map(s => ({ raw: s, clean: s, extra: 0 }))
            },
            {
              key: 'supplements_burger',
              label: 'Suppléments Burger',
              required: false,
              multi: true,
              maxChoices: 3,
              defaultChoice: '',
              choices: [
                { raw: 'Double Steak (+2,50 €)', clean: 'Double Steak', extra: 2.5 },
                { raw: 'Cheddar fondu (+1,00 €)', clean: 'Cheddar fondu', extra: 1 },
                { raw: 'Oignons caramélisés (+0,90 €)', clean: 'Oignons caramélisés', extra: 0.9 }
              ]
            }
          );
        }
      }

      // Si c'est un Burger avec option "format", préparer aussi les sous-groupes Menu (Accompagnement + Boisson) affichés dès que "En Menu" est actif
      const hasBurgerFormat = groups.some(g => g.key === 'format');
      if (hasBurgerFormat && !groups.some(g => g.key === 'accompagnement' || g.key === 'menu_accompagnement')) {
        const drinkList = getLiveDrinkChoicesForPos();
        groups.push(
          {
            key: 'menu_accompagnement',
            label: 'Accompagnement du Menu',
            required: true,
            multi: false,
            maxChoices: 1,
            onlyWhenMenu: true,
            defaultChoice: 'Frites Maison',
            choices: [
              { raw: 'Frites Maison', clean: 'Frites Maison', extra: 0 },
              { raw: 'Frites Cheddar Fondu (+1,50 €)', clean: 'Frites Cheddar Fondu', extra: 1.5 }
            ]
          },
          {
            key: 'menu_boisson',
            label: 'Boisson 33cl du Menu',
            required: true,
            multi: false,
            maxChoices: 1,
            onlyWhenMenu: true,
            defaultChoice: drinkList[0] || 'Coca-Cola 33cl',
            choices: drinkList.map(d => ({ raw: d, clean: d, extra: 0 }))
          }
        );
      }

      return groups;
    }

    async function loadCatalog() {
      const grid = document.getElementById('pos-products-grid');
      if (grid && catalog.length === 0 && window.PHMotion) {
        window.PHMotion.renderSkeletonGrid(grid, 8, 'card');
      }
      try {
        const res = await fetch('/api/products');
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const raw = await res.json();
        catalog = Array.isArray(raw) ? raw.map(p => ({ ...p, name: decodeEnt(p.name) })) : [];
        renderCategories();
        renderProducts();
      } catch (e) {
        showFeedback('Impossible de charger le catalogue serveur.', 'error');
      }
    }

    function renderCategories() {
      const presentSlugs = new Set();
      catalog.forEach(p => (p.categories || []).forEach(c => { if (c && c.slug) presentSlugs.add(c.slug); }));
      const ordered = Object.keys(POS_CAT_META).filter(slug => slug === 'favorites' || presentSlugs.has(slug));
      const container = document.getElementById('pos-cats');
      container.innerHTML = ordered.map((slug) => {
        const meta = POS_CAT_META[slug];
        const isActive = activeCat === slug;
        const styleAttr = isActive
          ? `background:${meta.color};color:#FFFFFF;border-color:${meta.color};box-shadow:0 4px 12px ${meta.color}44;`
          : `border-color:${meta.color}55;`;
        return `
          <button type="button" data-pos-act="pick-cat" data-val="${esc(slug)}"
            style="${styleAttr}"
            class="px-3.5 py-2 rounded-xl text-xs font-extrabold shrink-0 border-2 flex items-center gap-1.5 ${isActive ? '' : 'pos-surface bg-[#FFFFFF] text-[#1F2937]'}">
            <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${isActive ? '#FFFFFF' : meta.color};"></span>
            <span>${esc(meta.label)}</span>
          </button>
        `;
      }).join('');
    }

    function renderProducts() {
      const q = (document.getElementById('pos-search').value || '').trim().toLowerCase();
      let filtered = [];
      if (q) {
        const qNorm = q.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
        filtered = catalog.filter(p => {
          const nm = String(p.name || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
          return nm.includes(qNorm);
        });
        if (window.PHMerchandising) filtered = window.PHMerchandising.sortProductsByPopularity(filtered);
      } else if (activeCat === 'favorites') {
        filtered = window.PHMerchandising
          ? window.PHMerchandising.getPosRushFavorites(catalog, 12)
          : catalog.slice(0, 12);
      } else {
        filtered = catalog.filter(p => (p.categories || []).some(c => c.slug === activeCat));
        if (window.PHMerchandising) filtered = window.PHMerchandising.sortProductsByPopularity(filtered);
      }
      const grid = document.getElementById('pos-products-grid');
      if (!filtered.length) {
        grid.innerHTML = '<div class="col-span-full py-12 text-center text-sm font-bold text-[#6B7280]">Aucun produit trouvé pour cette recherche.</div>';
        return;
      }
      grid.innerHTML = filtered.map(p => {
        const oos = p.stock_status === 'outofstock';
        const price = parseFloat(p.price || 0);
        const img = (p.images && p.images[0] && p.images[0].src) ? p.images[0].src : '';
        const configurable = hasProductOptions(p);
        const catMeta = getProductCatMeta(p);
        const sales = Number(p.sales_count || 0);
        const savLbl = p.savings_label || '';
        const primaryAction = oos ? '' : (configurable ? `data-pos-act="open-variant" data-pid="${p.id}"` : `data-pos-act="quick-add" data-pid="${p.id}"`);
        return `
          <div data-press class="pos-surface bg-[#FFFFFF] border border-[#ECECEF] rounded-2xl overflow-hidden flex flex-col justify-between shadow-sm ${oos ? 'opacity-50 grayscale' : 'hover:shadow-md'}" style="border-top: 5px solid ${catMeta.color};">
            <div ${primaryAction} class="cursor-pointer p-2.5 pb-1.5">
              <div class="relative aspect-[4/3] bg-[#F7F7F8] rounded-xl overflow-hidden mb-2">
                ${img ? `<img src="${esc(img)}" alt="" loading="lazy" class="w-full h-full object-cover">` : ''}
                <span class="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-md text-[9px] font-black uppercase tracking-wider text-[#FFFFFF] shadow-sm" style="background:${catMeta.color};">${esc(catMeta.short)}</span>
                ${sales > 0 ? `<span class="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-black/75 text-[#FDE047] text-[9px] font-black">🔥 ${sales}</span>` : ''}
                ${savLbl && !oos ? `<span class="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-md bg-[#FEF3C7] text-[#92400E] text-[9px] font-extrabold shadow-sm">${esc(savLbl)}</span>` : ''}
                ${oos ? `<span class="absolute inset-0 bg-black/65 text-[#FFFFFF] flex items-center justify-center text-xs font-extrabold uppercase">Épuisé 86</span>` : ''}
              </div>
              <div class="font-display font-extrabold text-sm leading-tight line-clamp-2">${esc(p.name)}</div>
            </div>
            <div class="flex items-center justify-between gap-1 px-2.5 py-2 border-t border-[#ECECEF]/70" style="background:${catMeta.soft}45;">
              <span class="font-display font-black text-base" style="color:${catMeta.color};">${price.toFixed(2).replace('.', ',')} €</span>
              <div class="flex gap-1">
                ${configurable && !oos ? `<button type="button" data-pos-act="open-variant" data-pid="${p.id}" class="pos-subsurface bg-[#FFFFFF] hover:bg-[#ECECEF] border border-[#DCE1E8] px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold text-[#111827]">Opts</button>` : ''}
                <button type="button" ${oos ? 'disabled' : primaryAction} style="${oos ? '' : `background:${catMeta.color};`}" class="px-3 py-1.5 rounded-lg text-[#FFFFFF] text-xs font-black disabled:bg-[#9CA3AF]">+</button>
              </div>
            </div>
          </div>
        `;
      }).join('');
      if (window.PHMotion && typeof window.PHMotion.initProgressiveImages === 'function') {
        window.PHMotion.initProgressiveImages(grid);
      }
    }

    document.getElementById('pos-search').addEventListener('input', renderProducts);

    function quickAdd(pid, triggerEl) {
      const prod = catalog.find(x => Number(x.id) === Number(pid));
      if (!prod || prod.stock_status === 'outofstock') return;
      if (hasProductOptions(prod)) {
        openVariantModal(prod.id);
        return;
      }
      const existingIdx = cart.findIndex(i => Number(i.productId) === Number(pid) && (!i.details || i.details.length === 0) && !i.size && !i.crust && !i.note && !i.comped);
      if (existingIdx >= 0) {
        cart[existingIdx].qty += 1;
        lastHighlightedIdx = existingIdx;
      } else {
        const unitP = parseFloat(prod.price || 0) || 0;
        cart.push({
          productId: prod.id,
          name: prod.name,
          price: unitP,
          origPrice: unitP,
          comped: false,
          qty: 1,
          skip_oven: isSkipOven(prod),
          size: '',
          base: '',
          crust: '',
          cooking: '',
          menu_tier: '',
          menu_side: '',
          menu_drink: '',
          included_sauce: '',
          bundle_name: '',
          extras: [],
          removals: [],
          note: '',
          details: [],
          selectedOptions: null,
          catColor: getProductCatMeta(prod).color
        });
        lastHighlightedIdx = cart.length - 1;
      }
      if (triggerEl && triggerEl.tagName === 'BUTTON') {
        const oldTxt = triggerEl.textContent;
        triggerEl.textContent = '✓';
        setTimeout(() => { triggerEl.textContent = oldTxt; }, 380);
      }
      renderCart();
    }

    function isPosModalBurgerInMenuMode() {
      if (!posModalState) return false;
      const fmtVal = String(posModalState.single?.format || '').toLowerCase();
      return fmtVal.includes('menu');
    }

    function computePosModalPrice() {
      if (!posModalState || !varProd) return 0;
      let total = parseFloat(varProd.price || 0) || 0;
      const inMenu = isPosModalBurgerInMenuMode();
      posModalState.schema.forEach(group => {
        if (group.onlyWhenMenu && !inMenu) return;
        if (!group.multi) {
          const pickedRaw = posModalState.single[group.key];
          const found = group.choices.find(c => c.raw === pickedRaw || c.clean === pickedRaw);
          if (found) total += Number(found.extra || 0);
        } else {
          const arr = Array.isArray(posModalState.multi[group.key]) ? posModalState.multi[group.key] : [];
          arr.forEach(pickedRaw => {
            const found = group.choices.find(c => c.raw === pickedRaw || c.clean === pickedRaw);
            if (found) total += Number(found.extra || 0);
          });
        }
      });
      return Math.round(total * 100) / 100;
    }

    function openVariantModal(pid, cartIdx = -1) {
      varProd = catalog.find(x => Number(x.id) === Number(pid));
      if (!varProd) return;
      editingCartIdx = cartIdx;
      const existing = (cartIdx >= 0 && cart[cartIdx]) ? cart[cartIdx] : null;
      const schema = getPosProductOptionSchema(varProd);

      const single = {};
      const multi = {};
      schema.forEach(g => {
        if (!g.multi) {
          single[g.key] = g.defaultChoice || (g.choices[0]?.raw || '');
        } else {
          multi[g.key] = [];
        }
      });

      let quickNotes = [];
      let freeNote = '';

      if (existing) {
        if (existing.selectedOptions && typeof existing.selectedOptions === 'object') {
          Object.entries(existing.selectedOptions.single || {}).forEach(([k, v]) => {
            if (v) single[k] = v;
          });
          Object.entries(existing.selectedOptions.multi || {}).forEach(([k, arr]) => {
            if (Array.isArray(arr)) multi[k] = [...arr];
          });
          if (Array.isArray(existing.selectedOptions.quickNotes)) {
            quickNotes = [...existing.selectedOptions.quickNotes];
          }
          if (existing.selectedOptions.freeNote !== undefined) {
            freeNote = String(existing.selectedOptions.freeNote || '');
          }
        } else {
          // Reconstruction intelligente si la ligne vient d'un "Recommander" historique
          schema.forEach(g => {
            if (!g.multi) {
              if (g.key === 'taille' && existing.size) {
                const m = g.choices.find(c => c.raw === existing.size || c.clean === existing.size);
                if (m) single[g.key] = m.raw;
              } else if (g.key === 'base' && existing.base) {
                const m = g.choices.find(c => c.raw === existing.base || c.clean === existing.base);
                if (m) single[g.key] = m.raw;
              } else if (g.key === 'format' && existing.menu_tier) {
                const m = g.choices.find(c => c.raw.includes('Menu') || c.clean === existing.menu_tier);
                if (m) single[g.key] = m.raw;
              } else if ((g.key === 'accompagnement' || g.key === 'menu_accompagnement') && existing.menu_side) {
                const m = g.choices.find(c => c.raw === existing.menu_side || c.clean === existing.menu_side);
                if (m) single[g.key] = m.raw;
              } else if ((g.key === 'boisson' || g.key === 'menu_boisson') && existing.menu_drink) {
                const m = g.choices.find(c => c.raw === existing.menu_drink || c.clean === existing.menu_drink);
                if (m) single[g.key] = m.raw;
              }
            } else {
              if (g.key === 'sauces' && existing.included_sauce) {
                const parts = String(existing.included_sauce).split(',').map(s => s.trim()).filter(Boolean);
                multi[g.key] = g.choices.filter(c => parts.includes(c.clean) || parts.includes(c.raw)).map(c => c.raw);
              } else if ((g.key === 'supplements_pizza' || g.key === 'supplements_burger') && Array.isArray(existing.extras)) {
                multi[g.key] = g.choices.filter(c => existing.extras.some(ex => ex.includes(c.clean))).map(c => c.raw);
              }
            }
          });
          if (Array.isArray(existing.removals)) {
            existing.removals.forEach(r => {
              if (POS_QUICK_KITCHEN_NOTES.includes(r) && !quickNotes.includes(r)) quickNotes.push(r);
            });
          }
          if (existing.cooking === 'Bien cuit' && !quickNotes.includes('Bien cuit')) {
            quickNotes.push('Bien cuit');
          }
          freeNote = existing.note || '';
          POS_QUICK_KITCHEN_NOTES.forEach(qn => {
            if (freeNote.includes(qn)) {
              if (!quickNotes.includes(qn)) quickNotes.push(qn);
              freeNote = freeNote.replace(qn, '').replace(/^[•\s,]+|[•\s,]+$/g, '').trim();
            }
          });
        }
      }

      posModalState = {
        prodId: varProd.id,
        schema,
        single,
        multi,
        quickNotes,
        freeNote
      };

      const imgSrc = (varProd.images && varProd.images[0] && varProd.images[0].src) ? varProd.images[0].src : '';
      const imgEl = document.getElementById('pos-var-img');
      if (imgEl) {
        if (imgSrc) { imgEl.src = imgSrc; imgEl.classList.remove('hidden'); }
        else { imgEl.classList.add('hidden'); }
      }
      document.getElementById('pos-var-title').textContent = varProd.name;
      const badgeEl = document.getElementById('pos-var-badge');
      if (badgeEl) {
        if (varProd.savings_label) {
          badgeEl.textContent = varProd.savings_label;
          badgeEl.classList.remove('hidden');
        } else {
          badgeEl.classList.add('hidden');
        }
      }
      const baseP = parseFloat(varProd.price || 0) || 0;
      document.getElementById('pos-var-sub').textContent = `Prix de base : ${fmtPosEur(baseP)}${varProd.short_description ? ' • ' + varProd.short_description.replace(/<[^>]+>/g, '') : ''}`;
      const noteInp = document.getElementById('pos-var-note');
      if (noteInp) noteInp.value = freeNote;
      const confirmLbl = document.getElementById('pos-var-confirm-lbl');
      if (confirmLbl) confirmLbl.textContent = cartIdx >= 0 ? '✓ Mettre à jour la ligne' : '✓ Valider & Ajouter au ticket';

      renderPosVariantModalBody();
      document.getElementById('pos-variant-modal').classList.replace('hidden', 'flex');
    }

    function renderPosVariantModalBody() {
      if (!posModalState || !varProd) return;
      const container = document.getElementById('pos-var-dynamic-groups');
      const inMenu = isPosModalBurgerInMenuMode();

      if (container) {
        const visibleGroups = posModalState.schema.filter(g => !g.onlyWhenMenu || inMenu);
        if (visibleGroups.length === 0) {
          container.innerHTML = `<div class="rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-3.5 text-xs font-bold text-[#64748B]">Produit standard — ajoutez des remarques cuisine rapides ci-dessous si besoin.</div>`;
        } else {
          container.innerHTML = visibleGroups.map(group => {
            if (!group.multi) {
              const currentVal = posModalState.single[group.key] || group.defaultChoice;
              return `
                <div class="space-y-2">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-extrabold text-[#111827] uppercase tracking-wide">${esc(group.label)}</span>
                    <span class="px-2 py-0.5 rounded-full bg-[#FEE2E2] text-[#B91C1C] text-[10px] font-black uppercase">Obligatoire</span>
                  </div>
                  <div class="grid grid-cols-2 gap-2">
                    ${group.choices.map((ch, cIdx) => {
                      const active = currentVal === ch.raw;
                      return `
                        <button type="button" data-pos-act="single-opt" data-key="${esc(group.key)}" data-idx="${cIdx}"
                          class="py-2.5 px-3 rounded-xl border-2 text-left transition flex items-center justify-between gap-2 ${active ? 'border-[#D62828] bg-[#FEF2F2] text-[#D62828] shadow-xs' : 'border-[#E2E8F0] bg-[#FFFFFF] hover:border-[#CBD5E1] text-[#111827]'}">
                          <span class="text-xs font-extrabold leading-snug">${active ? '✓ ' : ''}${esc(ch.clean)}</span>
                          ${ch.extra > 0 ? `<span class="px-1.5 py-0.5 rounded-md ${active ? 'bg-[#D62828] text-[#FFFFFF]' : 'bg-[#F1F5F9] text-[#475569]'} text-[10px] font-black shrink-0">+${fmtPosEur(ch.extra)}</span>` : ''}
                        </button>
                      `;
                    }).join('')}
                  </div>
                </div>
              `;
            } else {
              const selectedArr = Array.isArray(posModalState.multi[group.key]) ? posModalState.multi[group.key] : [];
              const maxLbl = group.maxChoices < group.choices.length ? `Optionnel • Max ${group.maxChoices} (${selectedArr.length}/${group.maxChoices})` : `Optionnel (${selectedArr.length})`;
              return `
                <div class="space-y-2">
                  <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-extrabold text-[#111827] uppercase tracking-wide">${esc(group.label)}</span>
                    <span class="px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#475569] text-[10px] font-extrabold">${esc(maxLbl)}</span>
                  </div>
                  <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    ${group.choices.map((ch, cIdx) => {
                      const active = selectedArr.includes(ch.raw);
                      return `
                        <button type="button" data-pos-act="multi-opt" data-key="${esc(group.key)}" data-idx="${cIdx}"
                          class="py-2.5 px-2.5 rounded-xl border-2 text-left transition flex items-center justify-between gap-1.5 ${active ? 'border-[#16A34A] bg-[#ECFDF5] text-[#15803D] shadow-xs' : 'border-[#E2E8F0] bg-[#FFFFFF] hover:border-[#CBD5E1] text-[#111827]'}">
                          <span class="text-xs font-extrabold truncate">${active ? '✓ ' : ''}${esc(ch.clean)}</span>
                          ${ch.extra > 0 ? `<span class="text-[10px] font-black ${active ? 'text-[#15803D]' : 'text-[#64748B]'} shrink-0">+${fmtPosEur(ch.extra)}</span>` : ''}
                        </button>
                      `;
                    }).join('')}
                  </div>
                </div>
              `;
            }
          }).join('');
        }
      }

      const qnContainer = document.getElementById('pos-var-quick-notes');
      if (qnContainer) {
        qnContainer.innerHTML = POS_QUICK_KITCHEN_NOTES.map((tag, idx) => {
          const active = posModalState.quickNotes.includes(tag);
          const isSans = tag.toLowerCase().startsWith('sans ');
          const actCls = isSans
            ? 'border-[#DC2626] bg-[#DC2626] text-[#FFFFFF] shadow-xs'
            : 'border-[#D97706] bg-[#FEF3C7] text-[#92400E] shadow-xs';
          return `
            <button type="button" data-pos-act="quick-knote" data-idx="${idx}"
              class="px-3 py-1.5 rounded-xl border-2 text-xs font-extrabold transition ${active ? actCls : 'border-[#CBD5E1] bg-[#FFFFFF] text-[#334155] hover:border-[#94A3B8]'}">
              ${active ? (isSans ? '✕ ' : '🔥 ') : ''}${esc(tag)}
            </button>
          `;
        }).join('');
      }

      const unitPrice = computePosModalPrice();
      const priceBadge = document.getElementById('pos-var-price-badge');
      if (priceBadge) {
        priceBadge.textContent = fmtPosEur(unitPrice);
      }
    }

    function selectPosSingleOption(groupKey, choiceIdx) {
      if (!posModalState) return;
      const grp = posModalState.schema.find(g => g.key === groupKey);
      if (!grp || !grp.choices[choiceIdx]) return;
      posModalState.single[groupKey] = grp.choices[choiceIdx].raw;
      renderPosVariantModalBody();
    }

    function togglePosMultiOption(groupKey, choiceIdx) {
      if (!posModalState) return;
      const grp = posModalState.schema.find(g => g.key === groupKey);
      if (!grp || !grp.choices[choiceIdx]) return;
      const rawVal = grp.choices[choiceIdx].raw;
      const cur = Array.isArray(posModalState.multi[groupKey]) ? posModalState.multi[groupKey] : [];
      const pos = cur.indexOf(rawVal);
      if (pos >= 0) {
        cur.splice(pos, 1);
      } else {
        if (grp.maxChoices && cur.length >= grp.maxChoices) {
          cur.shift();
        }
        cur.push(rawVal);
      }
      posModalState.multi[groupKey] = cur;
      renderPosVariantModalBody();
    }

    function togglePosQuickKitchenNote(idx) {
      if (!posModalState) return;
      const tag = POS_QUICK_KITCHEN_NOTES[idx];
      if (!tag) return;
      const i = posModalState.quickNotes.indexOf(tag);
      if (i >= 0) posModalState.quickNotes.splice(i, 1);
      else posModalState.quickNotes.push(tag);
      renderPosVariantModalBody();
    }

    function closeVariantModal() {
      editingCartIdx = -1;
      posModalState = null;
      document.getElementById('pos-variant-modal').classList.replace('flex', 'hidden');
    }

    function confirmVariantAdd() {
      if (!varProd || !posModalState) return;
      const price = computePosModalPrice();
      const s = posModalState.single || {};
      const m = posModalState.multi || {};
      const inMenu = isPosModalBurgerInMenuMode();

      const size = s.taille ? stripChoicePriceSuffix(s.taille) : (s.variation ? stripChoicePriceSuffix(s.variation) : '');
      const base = s.base ? stripChoicePriceSuffix(s.base) : '';
      const crust = s.pate ? stripChoicePriceSuffix(s.pate) : '';

      // Menu / Formule / Plats de Box
      let menuTier = '';
      let bundleName = '';
      const bundleMains = [];
      if (s.format && inMenu) {
        menuTier = 'En Menu (+Frites & Boisson)';
      }
      ['burger', 'pizza', 'pizza_1', 'pizza_2', 'pizza_3'].forEach(k => {
        if (s[k]) {
          const cleanM = stripChoicePriceSuffix(s[k]);
          const prefix = k === 'burger' ? 'Burger' : (k === 'pizza' ? 'Pizza' : k.replace('pizza_', 'Pizza '));
          bundleMains.push(`${prefix}: ${cleanM}`);
        }
      });
      if (bundleMains.length > 0) {
        bundleName = bundleMains.join(' • ');
        if (!menuTier) menuTier = bundleName;
      }

      const menuSide = s.accompagnement
        ? stripChoicePriceSuffix(s.accompagnement)
        : (inMenu && s.menu_accompagnement ? stripChoicePriceSuffix(s.menu_accompagnement) : '');

      const drinksPicked = [];
      if (s.boisson) drinksPicked.push(stripChoicePriceSuffix(s.boisson));
      if (s.boisson_1) drinksPicked.push(stripChoicePriceSuffix(s.boisson_1));
      if (s.boisson_2) drinksPicked.push(stripChoicePriceSuffix(s.boisson_2));
      if (inMenu && s.menu_boisson) drinksPicked.push(stripChoicePriceSuffix(s.menu_boisson));
      const menuDrink = drinksPicked.join(', ');

      const saucesArr = (Array.isArray(m.sauces) ? m.sauces : []).map(stripChoicePriceSuffix);
      const includedSauce = saucesArr.join(', ');

      const extrasArr = [
        ...(Array.isArray(m.supplements_pizza) ? m.supplements_pizza : []),
        ...(Array.isArray(m.supplements_burger) ? m.supplements_burger : [])
      ].map(stripChoicePriceSuffix);

      const quickNotes = Array.isArray(posModalState.quickNotes) ? [...posModalState.quickNotes] : [];
      const removals = quickNotes.filter(q => q.toLowerCase().startsWith('sans '));
      const nonRemovalQuick = quickNotes.filter(q => !q.toLowerCase().startsWith('sans '));
      const cooking = quickNotes.includes('Bien cuit') ? 'Bien cuit' : '';
      const freeNote = (document.getElementById('pos-var-note')?.value || '').trim();
      const noteParts = [...nonRemovalQuick.filter(q => q !== 'Bien cuit'), freeNote].filter(Boolean);
      const finalNote = noteParts.join(' • ');

      const details = [
        menuTier,
        size ? `Taille: ${size}` : '',
        base ? `Base: ${base}` : '',
        crust,
        menuSide ? `Side: ${menuSide}` : '',
        menuDrink ? `Boisson: ${menuDrink}` : '',
        includedSauce ? `Sauces: ${includedSauce}` : '',
        ...extrasArr.map(e => `+ ${e}`),
        ...removals.map(r => `✕ ${r.toUpperCase()}`),
        cooking ? `🔥 ${cooking.toUpperCase()}` : '',
        finalNote ? `NOTE: ${finalNote}` : ''
      ].filter(Boolean);

      const prevItem = (editingCartIdx >= 0 && cart[editingCartIdx]) ? cart[editingCartIdx] : null;
      const isComped = Boolean(prevItem?.comped);

      const updated = {
        productId: varProd.id,
        name: varProd.name,
        price: isComped ? 0 : price,
        origPrice: price,
        comped: isComped,
        qty: prevItem ? prevItem.qty : 1,
        skip_oven: isSkipOven(varProd),
        menu_tier: menuTier,
        bundle_name: bundleName,
        size,
        base,
        crust,
        cooking,
        menu_side: menuSide,
        menu_drink: menuDrink,
        included_sauce: includedSauce,
        extras: extrasArr,
        removals,
        note: finalNote,
        details,
        selectedOptions: {
          single: { ...s },
          multi: JSON.parse(JSON.stringify(m)),
          quickNotes,
          freeNote
        },
        catColor: getProductCatMeta(varProd).color
      };

      if (editingCartIdx >= 0 && cart[editingCartIdx]) {
        cart[editingCartIdx] = updated;
        lastHighlightedIdx = editingCartIdx;
      } else {
        cart.push(updated);
        lastHighlightedIdx = cart.length - 1;
      }
      closeVariantModal();
      renderCart();
    }

    function toggleCartLinePanel(idx) {
      selectedCartIdx = (selectedCartIdx === idx) ? -1 : idx;
      renderCart();
    }

    function toggleCartLineComp(idx) {
      const it = cart[idx];
      if (!it) return;
      if (it.comped) {
        it.price = it.origPrice !== undefined ? it.origPrice : it.price;
        it.comped = false;
      } else {
        it.origPrice = it.price;
        it.price = 0;
        it.comped = true;
      }
      lastHighlightedIdx = idx;
      renderCart();
    }

    function removeCartLine(idx) {
      if (!cart[idx]) return;
      cart.splice(idx, 1);
      selectedCartIdx = -1;
      renderCart();
    }

    function changeQty(idx, delta) {
      if (!cart[idx]) return;
      cart[idx].qty += delta;
      if (cart[idx].qty <= 0) {
        cart.splice(idx, 1);
        lastHighlightedIdx = -1;
        selectedCartIdx = -1;
      } else if (delta > 0) {
        lastHighlightedIdx = idx;
      }
      renderCart();
    }

    // =========================================================================
    // MISE EN ATTENTE DE COMMANDE (PARKING TICKETS ISOLÉ PAR TENANT)
    // =========================================================================
    function getHeldKey() {
      const tid = String(window.PH_TENANT_ID || 'default').replace(/[^a-z0-9_-]/gi, '') || 'default';
      return 'ph_pos_held_orders_' + tid;
    }
    function readHeldOrders() {
      try {
        const arr = JSON.parse(localStorage.getItem(getHeldKey()) || '[]');
        return Array.isArray(arr) ? arr : [];
      } catch (e) { return []; }
    }
    function writeHeldOrders(list) {
      try { localStorage.setItem(getHeldKey(), JSON.stringify(list)); } catch (e) {}
      updateHeldBadge();
    }
    function updateHeldBadge() {
      const list = readHeldOrders();
      const b = document.getElementById('pos-held-badge');
      if (b) b.textContent = String(list.length);
    }
    function holdCurrentOrder() {
      if (!cart.length) { showFeedback('Ajoutez au moins un produit avant de mettre en attente.', 'warn'); return; }
      const list = readHeldOrders();
      const label = document.getElementById('pos-customer').value.trim() || `Client #${list.length + 1}`;
      list.unshift({
        id: 'h_' + Date.now(),
        label,
        orderType,
        note: document.getElementById('pos-order-note').value.trim(),
        savedAt: new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
        total: cartTotal(),
        items: JSON.parse(JSON.stringify(cart))
      });
      writeHeldOrders(list.slice(0, 15));
      cart = [];
      selectedCartIdx = -1;
      paymentSplits = [];
      document.getElementById('pos-customer').value = '';
      document.getElementById('pos-order-note').value = '';
      renderCart();
      showFeedback(`Ticket « ${label} » mis en attente. Vous pouvez encaisser le client suivant.`, 'ok');
    }
    function openHeldModal() {
      const list = readHeldOrders();
      const box = document.getElementById('pos-held-list');
      if (!list.length) {
        box.innerHTML = '<div class="py-10 text-center text-xs font-bold text-[#6B7280]">Aucun ticket en attente pour le moment.</div>';
      } else {
        box.innerHTML = list.map((h, idx) => `
          <div class="pos-subsurface bg-[#F7F7F8] border border-[#E2E8F0] rounded-xl p-3 flex items-center justify-between gap-3">
            <div class="min-w-0">
              <div class="font-display font-extrabold text-sm truncate">${esc(h.label)} <span class="text-[10px] font-bold text-[#6B7280]">• ${esc(h.savedAt)} • ${esc(h.orderType)}</span></div>
              <div class="text-xs text-[#475569] truncate">${h.items.reduce((s, i) => s + i.qty, 0)} article(s) — <strong class="text-brand">${Number(h.total || 0).toFixed(2).replace('.', ',')} €</strong></div>
            </div>
            <div class="flex gap-1.5 shrink-0">
              <button type="button" data-pos-act="resume-held" data-idx="${idx}" class="px-3 py-1.5 rounded-lg bg-[#16A34A] text-[#FFFFFF] text-xs font-extrabold">Reprendre</button>
              <button type="button" data-pos-act="delete-held" data-idx="${idx}" class="px-2.5 py-1.5 rounded-lg bg-[#FEF2F2] text-[#DC2626] text-xs font-extrabold">✕</button>
            </div>
          </div>
        `).join('');
      }
      document.getElementById('pos-held-modal').classList.replace('hidden', 'flex');
    }
    function closeHeldModal() { document.getElementById('pos-held-modal').classList.replace('flex', 'hidden'); }
    function resumeHeldOrder(idx) {
      const list = readHeldOrders();
      const h = list[idx];
      if (!h) return;
      if (cart.length > 0) holdCurrentOrder();
      const freshList = readHeldOrders();
      const targetIdx = freshList.findIndex(x => x.id === h.id);
      if (targetIdx >= 0) freshList.splice(targetIdx, 1);
      writeHeldOrders(freshList);
      cart = h.items || [];
      setOrderType(h.orderType || 'Sur Place');
      document.getElementById('pos-customer').value = h.label || '';
      document.getElementById('pos-order-note').value = h.note || '';
      closeHeldModal();
      renderCart();
      showFeedback(`Ticket « ${h.label} » repris !`, 'ok');
    }
    function deleteHeldOrder(idx) {
      const list = readHeldOrders();
      list.splice(idx, 1);
      writeHeldOrders(list);
      openHeldModal();
    }

    // =========================================================================
    // PARTAGE D'ADDITION (÷2 / ÷3 / ÷4) & PAIEMENT MIXTE
    // =========================================================================
    const SPLIT_METHOD_LABELS = { cod: '💵 Espèces', kiosk_nfc: '💳 CB / TPE', ticket_resto: '🍽️ Ticket Resto / Swile' };
    function openSplitModal() {
      if (!cart.length) { showFeedback('Le ticket est vide.', 'warn'); return; }
      document.getElementById('pos-split-total-lbl').textContent = cartTotal().toFixed(2).replace('.', ',') + ' €';
      document.getElementById('pos-equal-split-result').classList.add('hidden');
      renderSplitPartsUI();
      document.getElementById('pos-split-modal').classList.replace('hidden', 'flex');
    }
    function closeSplitModal() { document.getElementById('pos-split-modal').classList.replace('flex', 'hidden'); }
    function computeEqualSplit(n) {
      const tot = cartTotal();
      const share = Math.round((tot / n) * 100) / 100;
      const box = document.getElementById('pos-equal-split-result');
      box.innerHTML = `<div class="text-[11px] font-bold text-[#6B21A8] uppercase">Partage en ${n} parts égales</div><div class="font-display text-3xl font-black text-[#6B21A8] mt-0.5">${share.toFixed(2).replace('.', ',')} € <span class="text-sm font-bold">/ pers.</span></div>`;
      box.classList.remove('hidden');
    }
    function renderSplitPartsUI() {
      const tot = cartTotal();
      const paid = paymentSplits.reduce((s, p) => s + Number(p.amount || 0), 0);
      const rem = Math.max(0, Math.round((tot - paid) * 100) / 100);
      const remEl = document.getElementById('pos-split-remaining');
      if (remEl) remEl.textContent = rem.toFixed(2).replace('.', ',') + ' €';
      const amtInput = document.getElementById('pos-split-amount');
      if (amtInput && !amtInput.value) amtInput.value = rem > 0 ? rem.toFixed(2) : '';
      const listEl = document.getElementById('pos-split-parts-list');
      if (listEl) {
        listEl.innerHTML = paymentSplits.map((sp, i) => `
          <div class="flex items-center justify-between bg-[#F7F7F8] border border-[#E2E8F0] rounded-lg px-3 py-1.5 text-xs font-extrabold">
            <span>${SPLIT_METHOD_LABELS[sp.method] || sp.method}</span>
            <span class="flex items-center gap-2">
              <strong class="text-brand">${Number(sp.amount).toFixed(2).replace('.', ',')} €</strong>
              <button type="button" data-pos-act="remove-split" data-idx="${i}" class="text-[#DC2626]">✕</button>
            </span>
          </div>
        `).join('');
      }
      updateSplitSummaryBar();
    }
    function addPaymentSplitPart() {
      const method = document.getElementById('pos-split-method').value;
      const amt = Math.round((parseFloat(document.getElementById('pos-split-amount').value || '0') || 0) * 100) / 100;
      if (amt <= 0) return;
      paymentSplits.push({ method, amount: amt });
      document.getElementById('pos-split-amount').value = '';
      renderSplitPartsUI();
    }
    function clearPaymentSplits() {
      paymentSplits = [];
      updateSplitSummaryBar();
    }
    function updateSplitSummaryBar() {
      const bar = document.getElementById('pos-split-summary-bar');
      const txt = document.getElementById('pos-split-summary-txt');
      if (!bar || !txt) return;
      if (!paymentSplits.length) { bar.classList.add('hidden'); return; }
      const tot = cartTotal();
      const paid = paymentSplits.reduce((s, p) => s + Number(p.amount || 0), 0);
      const rem = Math.max(0, Math.round((tot - paid) * 100) / 100);
      const partsStr = paymentSplits.map(p => `${Number(p.amount).toFixed(2).replace('.', ',')}€ ${SPLIT_METHOD_LABELS[p.method] || p.method}`).join(' + ');
      txt.textContent = partsStr + (rem > 0 ? ` (+ ${rem.toFixed(2).replace('.', ',')}€ solde)` : ' ✓ Soldé');
      bar.classList.remove('hidden');
    }
    function applyPaymentSplitsAndClose() {
      updateSplitSummaryBar();
      closeSplitModal();
      if (paymentSplits.length) showFeedback('Paiement mixte configuré — cliquez sur Encaisser pour finaliser.', 'ok');
    }

    // =========================================================================
    // CLÔTURE DE CAISSE VISUELLE DU JOUR (PROTÉGÉE PIN MANAGER)
    // =========================================================================
    async function openDailyZModal(mgr) {
      const modal = document.getElementById('pos-z-modal');
      const body = document.getElementById('pos-z-body');
      const meta = document.getElementById('pos-z-meta');
      const csvLink = document.getElementById('pos-z-csv-link');
      const tenantParam = encodeURIComponent(window.PH_TENANT_ID || 'default');
      if (csvLink) csvLink.href = `/api/pos/daily-z?format=csv&tenant=${tenantParam}`;
      if (meta) meta.textContent = `Validé par ${mgr?.name || 'Manager'} • Chargement...`;
      if (body) body.innerHTML = '<div class="py-8 text-center text-xs font-bold text-[#6B7280]">Calcul des encaissements du jour...</div>';
      modal.classList.replace('hidden', 'flex');
      try {
        const res = await fetch('/api/pos/daily-z');
        const z = await res.json();
        const f = v => Number(v || 0).toFixed(2).replace('.', ',') + ' €';
        if (meta) meta.textContent = `Journée du ${z.date} • Manager : ${mgr?.name || 'Manager'}`;
        const tot = Math.max(0.01, Number(z.total_ca || 0));
        const pct = v => Math.min(100, Math.round((Number(v || 0) / tot) * 100));
        body.innerHTML = `
          <div class="grid grid-cols-3 gap-2.5">
            <div class="rounded-2xl bg-[#111827] text-[#FFFFFF] p-3.5 text-center">
              <div class="text-[10px] font-bold uppercase opacity-75">CA Total Jour</div>
              <div class="font-display text-2xl font-black text-[#4ADE80] mt-1">${f(z.total_ca)}</div>
            </div>
            <div class="pos-subsurface rounded-2xl bg-[#F7F7F8] border border-[#E2E8F0] p-3.5 text-center">
              <div class="text-[10px] font-bold uppercase text-[#6B7280]">Commandes</div>
              <div class="font-display text-2xl font-black mt-1">${z.orders_count || 0}</div>
            </div>
            <div class="pos-subsurface rounded-2xl bg-[#F7F7F8] border border-[#E2E8F0] p-3.5 text-center">
              <div class="text-[10px] font-bold uppercase text-[#6B7280]">Panier Moyen</div>
              <div class="font-display text-2xl font-black text-brand mt-1">${f(z.average_basket)}</div>
            </div>
          </div>
          <div class="pos-subsurface rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 space-y-3">
            <div class="text-xs font-extrabold uppercase text-[#475569]">Répartition par moyen de paiement</div>
            ${[
              ['💳 Carte Bancaire (CB / TPE)', z.breakdown?.cb || 0, '#2563EB'],
              ['💵 Espèces (Cash)', z.breakdown?.cash || 0, '#16A34A'],
              ['🍽️ Ticket Restaurant / Swile', z.breakdown?.ticket_resto || 0, '#9333EA']
            ].map(([lbl, val, col]) => `
              <div>
                <div class="flex justify-between text-xs font-extrabold mb-1"><span>${lbl}</span><span>${f(val)} (${z.total_ca > 0 ? pct(val) : 0}%)</span></div>
                <div class="h-2.5 bg-[#E2E8F0] rounded-full overflow-hidden"><div style="width:${z.total_ca > 0 ? pct(val) : 0}%;background:${col};" class="h-full rounded-full"></div></div>
              </div>
            `).join('')}
          </div>
        `;
      } catch (e) {
        body.innerHTML = '<div class="p-4 rounded-xl bg-[#FEF2F2] text-[#991B1B] text-xs font-bold">Impossible de charger le résumé du jour.</div>';
      }
    }
    function closeZModal() { document.getElementById('pos-z-modal').classList.replace('flex', 'hidden'); }

    function clearCartPrompt() {
      if (!cart.length) return;
      const box = document.getElementById('pos-feedback');
      box.className = 'mx-3.5 mt-2.5 px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-between gap-2 shrink-0 bg-[#FEF3C7] text-[#92400E]';
      box.innerHTML = `<span>Vider tout le ticket ?</span><span class="flex gap-1.5"><button type="button" data-pos-act="confirm-clear-cart" class="px-2 py-0.5 rounded bg-[#D62828] text-[#FFF]">Oui</button><button type="button" data-pos-act="hide-el" data-target="pos-feedback" class="px-2 py-0.5 rounded bg-[#FFF] text-[#1A1A1A]">Non</button></span>`;
      box.classList.remove('hidden');
    }

    function getCartItemSummaryLines(item) {
      if (!item) return [];
      if (Array.isArray(item.details) && item.details.length > 0) return item.details;
      return [
        item.menu_tier,
        item.size,
        item.base ? `Base ${item.base}` : '',
        item.crust,
        item.menu_side ? `Side: ${item.menu_side}` : '',
        item.menu_drink ? `Boisson: ${item.menu_drink}` : '',
        item.included_sauce ? `Sauces: ${item.included_sauce}` : '',
        ...(Array.isArray(item.extras) ? item.extras.map(e => `+ ${e}`) : []),
        ...(Array.isArray(item.removals) ? item.removals.map(r => `✕ ${r.toUpperCase()}`) : []),
        item.cooking ? `🔥 ${item.cooking}` : '',
        item.note
      ].filter(Boolean);
    }

    function renderCart() {
      const list = document.getElementById('pos-cart-list');
      const hiIdx = lastHighlightedIdx;
      lastHighlightedIdx = -1;
      if (!cart.length) {
        list.innerHTML = '<div class="text-center text-xs text-[#6B7280] py-10 font-semibold">Touchez un produit à gauche pour démarrer le ticket.</div>';
      } else {
        list.innerHTML = cart.map((item, idx) => {
          const isOpen = selectedCartIdx === idx;
          const summaryArr = getCartItemSummaryLines(item);
          return `
          <div id="pos-line-${idx}" style="border-left: 4px solid ${item.catColor || 'var(--brand-primary, #D62828)'};" class="pos-subsurface bg-[#F7F7F8] rounded-xl p-2.5 space-y-2 ${idx === hiIdx ? 'ph-pos-line-flash' : ''} ${isOpen ? 'ring-2 ring-[#111827]/15' : ''}">
            <div data-pos-act="toggle-line-panel" data-idx="${idx}" class="flex items-center justify-between gap-2 cursor-pointer">
              <div class="min-w-0 flex-1">
                <div class="font-bold text-xs truncate flex items-center gap-1.5">
                  <span class="truncate">${esc(item.name)}</span>
                  ${item.comped ? '<span class="px-1.5 py-0.5 rounded bg-[#DCFCE7] text-[#15803D] text-[9px] font-black uppercase shrink-0">OFFERT</span>' : ''}
                </div>
                ${summaryArr.length > 0 ? `<div class="text-[11px] font-semibold text-[#475569] line-clamp-2 mt-0.5">${esc(summaryArr.join(' • '))}</div>` : ''}
                <div class="text-xs font-extrabold text-brand mt-0.5">${(item.price * item.qty).toFixed(2).replace('.', ',')} €</div>
              </div>
              <div class="flex items-center gap-1 shrink-0" data-pos-stop="1">
                <button type="button" data-pos-act="edit-line-variant" data-pid="${item.productId}" data-idx="${idx}" title="Modifier options / note cuisine" class="px-2 h-8 rounded-lg bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] border border-[#BFDBFE] text-[11px] font-extrabold">Opts</button>
                <button type="button" data-pos-act="change-qty" data-idx="${idx}" data-delta="-1" class="w-8 h-8 rounded-lg bg-[#FFFFFF] text-[#1A1A1A] font-black border border-[#DCE1E8]">-</button>
                <span class="w-5 text-center text-xs font-black">${item.qty}</span>
                <button type="button" data-pos-act="change-qty" data-idx="${idx}" data-delta="1" class="w-8 h-8 rounded-lg bg-[#FFFFFF] text-[#1A1A1A] font-black border border-[#DCE1E8]">+</button>
              </div>
            </div>
            ${isOpen ? `
              <div class="pt-2 border-t border-[#E2E8F0] flex flex-wrap gap-1.5">
                <button type="button" data-pos-act="change-qty" data-idx="${idx}" data-delta="1" class="px-2.5 py-1 rounded-lg bg-[#FFFFFF] border border-[#DCE1E8] text-[11px] font-extrabold">+1</button>
                <button type="button" data-pos-act="change-qty" data-idx="${idx}" data-delta="-1" class="px-2.5 py-1 rounded-lg bg-[#FFFFFF] border border-[#DCE1E8] text-[11px] font-extrabold">-1</button>
                <button type="button" data-pos-act="edit-line-variant" data-pid="${item.productId}" data-idx="${idx}" class="px-2.5 py-1 rounded-lg bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] text-[11px] font-extrabold">⚙️ Options</button>
                <button type="button" data-pos-act="toggle-comp" data-idx="${idx}" class="px-2.5 py-1 rounded-lg bg-[#ECFDF5] text-[#15803D] border border-[#BBF7D0] text-[11px] font-extrabold">${item.comped ? '↩ Facturer' : '🎁 Offrir'}</button>
                <button type="button" data-pos-act="remove-line" data-idx="${idx}" class="ml-auto px-2.5 py-1 rounded-lg bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA] text-[11px] font-extrabold">🗑 Suppr.</button>
              </div>
            ` : ''}
          </div>
        `;
        }).join('');
        if (hiIdx >= 0) {
          const el = document.getElementById('pos-line-' + hiIdx);
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
      }
      const plBar = document.getElementById('pos-promo-loy-bar');
      if (plBar) {
        const parts = [];
        if (posPromo.discount > 0) parts.push(`Promo ${posPromo.code || 'Auto'}: -${posPromo.discount.toFixed(2).replace('.', ',')} €`);
        if (manualDiscountPct > 0) parts.push(`Remise Mgr -${manualDiscountPct}%`);
        if (posLoyalty.phone) {
          parts.push(`Fidélité: ${posLoyalty.points} pts` + (posLoyalty.can_redeem ? ` <button type="button" data-pos-act="toggle-loyalty" class="ml-1 px-2 py-0.5 rounded bg-[#16A34A] text-[#FFFFFF] text-[10px]">${posLoyalty.redeem ? '✓ -' + posLoyalty.reward_value + '€ actif' : 'Utiliser -' + posLoyalty.reward_value + '€'}</button>` : ''));
        }
        if (parts.length) { plBar.innerHTML = parts.join(' • '); plBar.classList.remove('hidden'); }
        else plBar.classList.add('hidden');
      }

      const totEl = document.getElementById('pos-total-display');
      const delFee = orderType === 'Livraison' ? Math.max(0, parseFloat(document.getElementById('pos-del-fee')?.value || '0') || 0) : 0;
      const totVal = Math.round((cartTotal() + delFee) * 100) / 100;
      if (window.PHMotion) window.PHMotion.animatePrice(totEl, totVal, v => Number(v || 0).toFixed(2).replace('.', ',') + ' €');
      else totEl.textContent = totVal.toFixed(2).replace('.', ',') + ' €';
      const vatEl = document.getElementById('pos-vat-mini');
      if (vatEl) {
        const isTake = orderType === 'À Emporter' || orderType === 'Livraison';
        let tva55 = 0, tva10 = 0, tva20 = 0;
        cart.forEach(it => {
          const lt = it.comped ? 0 : (it.price * it.qty);
          const n = String(it.name || '').toLowerCase();
          if (/(bière|biere|vin|alcool|cidre|cocktail)/i.test(n)) tva20 += lt - (lt / 1.2);
          else if (isTake && (it.skip_oven || /(coca|eau|ice tea|oasis|fanta|sprite|boisson|tiramisu|glace|sauce)/i.test(n))) tva55 += lt - (lt / 1.055);
          else tva10 += lt - (lt / 1.1);
        });
        const partsVat = [];
        if (tva55 > 0.005) partsVat.push(`5,5%: ${tva55.toFixed(2).replace('.', ',')}€`);
        if (tva10 > 0.005 || !partsVat.length) partsVat.push(`10%: ${tva10.toFixed(2).replace('.', ',')}€`);
        if (tva20 > 0.005) partsVat.push(`20%: ${tva20.toFixed(2).replace('.', ',')}€`);
        vatEl.textContent = 'dont TVA ' + partsVat.join(' • ');
      }
      updateCashCalc();
    }

    async function triggerPosPrint() {
      if (lastReceiptTicket) {
        try {
          const ctrl = new AbortController();
          const t = setTimeout(() => ctrl.abort(), 900);
          const res = await fetch(POS_PRINT_BRIDGE_BASE + '/print', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(lastReceiptTicket),
            signal: ctrl.signal
          });
          clearTimeout(t);
          if (res.ok) { showFeedback('Ticket imprimé via Pont Thermique 80mm.', 'ok'); return; }
        } catch (e) {}
      }
      try { window.print(); } catch (e) {}
    }

    function buildThermalReceipt(orderId, items, total, explicitBuzzer) {
      const wl = window.pizzaHubBranding || { brand_name: 'Napoli Crust', address: '' };
      const trackUrl = `${window.location.origin}/track.html?order=${orderId}&tenant=${encodeURIComponent(window.PH_TENANT_ID || 'default')}`;
      const googleReviewUrl = String(wl.google_review_url || window.pizzaHubSettings?.google_review_url || '').trim();
      const buzzerNum = String(explicitBuzzer !== undefined ? explicitBuzzer : (document.getElementById('pos-bipper-input')?.value || '')).trim().replace(/^#/, '');
      const disc = cartDiscountAmount();
      lastReceiptTicket = {
        kind: 'CLIENT',
        brand_name: wl.brand_name || 'Napoli Crust',
        address: wl.address || '',
        order_id: orderId,
        buzzer_number: buzzerNum,
        service: orderType,
        payment_label: payMethod === 'cod' ? 'Especes' : 'Carte TPE',
        staff_name: activeStaff?.name || '',
        track_url: trackUrl,
        google_review_url: googleReviewUrl,
        discount_label: disc > 0 ? 'Remise / Promo / Fidelite' : '',
        discount_amount: disc,
        total,
        items: items.map(i => ({ qty: i.qty, name: i.name, total: i.price * i.qty, details: getCartItemSummaryLines(i) }))
      };
      const el = document.getElementById('pos-thermal-receipt');
      el.innerHTML = `
        <div style="text-align:center;border-bottom:1px dashed #000;padding-bottom:6px;margin-bottom:6px;">
          <div style="font-size:16px;font-weight:900;">${esc(wl.brand_name)}</div>
          ${wl.address ? `<div style="font-size:10px;">${esc(wl.address)}</div>` : ''}
          <div style="font-size:20px;font-weight:900;margin:4px 0;">TICKET #${orderId}</div>
          ${buzzerNum ? `<div style="font-size:16px;font-weight:900;border:1.5px solid #000;padding:2px 6px;display:inline-block;margin-bottom:4px;">BIPEUR #${esc(buzzerNum)}</div>` : ''}
          <div>POS COMPTOIR - ${esc(orderType)}${activeStaff ? ` • ${esc(activeStaff.name)}` : ''}</div>
          <div style="font-size:10px;">${new Date().toLocaleString('fr-FR')}</div>
        </div>
        ${items.map(i => {
          const dLines = getCartItemSummaryLines(i);
          return `
            <div style="margin-bottom:4px;">
              <div style="display:flex;justify-content:space-between;font-weight:700;"><span>${i.qty}x ${esc(i.name)}</span><span>${(i.price * i.qty).toFixed(2)} EUR</span></div>
              ${dLines.length > 0 ? `<div style="font-size:10px;padding-left:6px;">+ ${esc(dLines.join(' / '))}</div>` : ''}
            </div>
          `;
        }).join('')}
        ${disc > 0 ? `<div style="display:flex;justify-content:space-between;margin-top:4px;"><span>Remises</span><span>-${disc.toFixed(2)} EUR</span></div>` : ''}
        <div style="border-top:1px dashed #000;margin-top:6px;padding-top:6px;display:flex;justify-content:space-between;font-weight:900;font-size:14px;">
          <span>TOTAL TTC</span><span>${total.toFixed(2)} EUR</span>
        </div>
        <div style="text-align:center;margin-top:6px;font-size:10px;">Mode : ${payMethod === 'cod' ? 'Especes' : 'Carte TPE'}</div>
        ${googleReviewUrl ? `<div style="text-align:center;margin-top:8px;padding-top:6px;border-top:1px dashed #000;font-size:10px;font-weight:700;">★★★★★ Vous avez aime votre repas ?<br>Scannez le QR Google Avis ou rendez-vous sur :<br><span style="font-size:9px;word-break:break-all;font-weight:400;">${esc(googleReviewUrl)}</span></div>` : ''}
        <div style="text-align:center;margin-top:8px;">
          <img src="https://api.qrserver.com/v1/create-qr-code/?size=110x110&data=${encodeURIComponent(trackUrl)}" alt="QR Suivi" style="width:110px;height:110px;display:inline-block;">
          <div style="font-size:9px;margin-top:2px;">Scannez pour suivre la cuisson</div>
        </div>
      `;
    }

    async function submitPosOrder() {
      if (isSubmitting) return;
      if (!cart.length) {
        showFeedback('Le ticket est vide : ajoutez au moins un produit.', 'warn');
        return;
      }
      const total = cartTotal();
      if (payMethod === 'cod') {
        const given = parseFloat(cashRaw || '0') || 0;
        if (given > 0 && given < total) {
          showFeedback('Montant espèces reçu inférieur au total TTC.', 'error');
          return;
        }
      }

      isSubmitting = true;
      const btn = document.getElementById('pos-submit-btn');
      btn.disabled = true;
      btn.textContent = 'Envoi en cuisine...';

      const snapshot = cart.map(i => ({ ...i }));
      const customer = document.getElementById('pos-customer').value.trim() || 'Comptoir POS';
      const globalNote = document.getElementById('pos-order-note').value.trim();

      const discountTotal = cartDiscountAmount();
      const payLabelMap = { cod: 'Caisse POS (Espèces)', kiosk_nfc: 'Caisse POS (CB)', ticket_resto: 'Caisse POS (Ticket Resto / Swile)' };
      let finalSplits = [];
      if (paymentSplits.length > 0) {
        finalSplits = paymentSplits.map(s => ({
          method: s.method,
          label: s.label || (SPLIT_METHOD_LABELS[s.method] || s.method),
          amount: Number(s.amount || 0),
          tendered: Number(s.tendered ?? s.amount ?? 0),
          change: Number(s.change || 0)
        }));
        const covered = finalSplits.reduce((s, p) => s + p.amount, 0);
        const rem = Math.max(0, Math.round((total - covered) * 100) / 100);
        if (rem > 0) finalSplits.push({ method: payMethod, label: SPLIT_METHOD_LABELS[payMethod] || payMethod, amount: rem, tendered: rem, change: 0 });
      }
      const isMixed = finalSplits.length > 1;
      const finalPayMethod = isMixed ? 'mixed' : (finalSplits.length === 1 ? finalSplits[0].method : payMethod);
      const finalPayTitle = isMixed
        ? 'Caisse POS (Mixte: ' + finalSplits.map(s => `${Number(s.amount).toFixed(2).replace('.', ',')}€ ${s.label || SPLIT_METHOD_LABELS[s.method] || s.method}`).join(' + ') + ')'
        : (finalSplits.length === 1 && finalSplits[0].label ? `Caisse POS (${finalSplits[0].label})` : (payLabelMap[finalPayMethod] || 'Caisse POS'));

      const delFee = orderType === 'Livraison' ? Math.max(0, parseFloat(document.getElementById('pos-del-fee')?.value || '0') || 0) : 0;
      const bipperVal = (document.getElementById('pos-bipper-input')?.value || '').trim();
      const delPhone = (document.getElementById('pos-del-phone')?.value || '').trim();
      const delAddr = (document.getElementById('pos-del-address')?.value || '').trim();
      const delDriver = (document.getElementById('pos-del-driver')?.value || '').trim();
      if (orderType === 'Livraison' && !delAddr) {
        isSubmitting = false; btn.disabled = false; btn.textContent = '⚡ Encaisser CB Direct';
        showFeedback('Adresse client obligatoire pour une commande en Livraison.', 'warn');
        return;
      }

      const isExplicitBip = /^#|^(?:bipeur|bipper|buzzer)\s*/i.test(bipperVal);
      const payload = {
        source: 'pos',
        service_mode: orderType,
        bipper_number: bipperVal.replace(/^#/, '').trim(),
        bipper_explicit: isExplicitBip,
        table_number: (!isExplicitBip && orderType === 'Sur Place' && /^\d+[A-Za-z]?$/.test(bipperVal)) ? bipperVal : '',
        delivery_info: orderType === 'Livraison' ? { phone: delPhone, address: delAddr, driver: delDriver, fee: delFee } : undefined,
        pos_staff_name: activeStaff ? activeStaff.name : 'Manager',
        promo_code: posPromo.code || '',
        loyalty_phone: posLoyalty.phone || '',
        loyalty_redeem: Boolean(posLoyalty.can_redeem && posLoyalty.redeem),
        discount_amount: discountTotal,
        discount_label: manualDiscountType === 'pct' && manualDiscountVal > 0 ? `Remise -${manualDiscountVal}%` : (discountTotal > 0 ? 'Remise POS / Promo' : ''),
        payment_method: finalPayMethod,
        payment_method_title: finalPayTitle,
        payment_splits: finalSplits,
        status: 'processing',
        customer_note: (window.PH_POS_NAME ? `[${window.PH_POS_NAME}] ` : '') + (globalNote || 'Commande enregistrée en caisse POS'),
        billing: { first_name: customer, last_name: `[${orderType}]`, phone: delPhone || posLoyalty.phone || '' },
        fee_lines: discountTotal > 0 ? [{ name: 'Remise POS / Promo / Fidélité', total: (-discountTotal).toFixed(2) }] : [],
        line_items: snapshot.map(i => {
          const meta = [];
          if (i.skip_oven) meta.push({ key: '_skip_oven', value: '1' });
          if (i.menu_tier) meta.push({ key: 'Menu', value: i.menu_tier });
          if (i.bundle_name) meta.push({ key: 'Formule', value: i.bundle_name });
          if (i.size) meta.push({ key: 'Format', value: i.size });
          if (i.base) meta.push({ key: 'Base', value: i.base });
          if (i.crust) meta.push({ key: 'Pâte', value: i.crust });
          if (i.cooking) meta.push({ key: 'Cuisson', value: i.cooking });
          if (i.menu_side) meta.push({ key: 'Accompagnement', value: i.menu_side });
          if (i.menu_drink) meta.push({ key: 'Boisson', value: i.menu_drink });
          if (i.included_sauce) meta.push({ key: 'Sauces incluses', value: i.included_sauce });
          if (Array.isArray(i.extras) && i.extras.length > 0) meta.push({ key: 'Extras', value: i.extras.join(', ') });
          if (Array.isArray(i.removals) && i.removals.length > 0) meta.push({ key: 'Retraits', value: i.removals.join(', ') });
          if (i.note) meta.push({ key: 'Note', value: i.note });
          return {
            product_id: i.productId,
            name: i.name,
            quantity: i.qty,
            price: i.price,
            orig_price: i.origPrice ?? i.price,
            is_comped: Boolean(i.comped),
            subtotal: (i.price * i.qty).toFixed(2),
            total: (i.price * i.qty).toFixed(2),
            skip_oven: i.skip_oven,
            menu_tier: i.menu_tier || '',
            bundle_name: i.bundle_name || '',
            size: i.size || '',
            base: i.base || '',
            crust: i.crust || '',
            cooking: i.cooking || '',
            menu_side: i.menu_side || '',
            menu_drink: i.menu_drink || '',
            included_sauce: i.included_sauce || '',
            extras: Array.isArray(i.extras) ? i.extras : [],
            removals: Array.isArray(i.removals) ? i.removals : [],
            note: i.note || '',
            meta_data: meta
          };
        })
      };

      if (window.PHPosOffline && !payload.client_uuid) {
        payload.client_uuid = window.PHPosOffline.genUuid();
      }
      try {
        if (!navigator.onLine && window.PHPosOffline) {
          throw new TypeError('OFFLINE_MODE');
        }
        const res = await posFetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
        const created = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(created.error || ('Erreur serveur ' + res.status));
        if (typeof applyRealtimeHistoryEvent === 'function') applyRealtimeHistoryEvent('new', created);
        buildThermalReceipt(created.id || '--', snapshot, total + delFee);
        document.getElementById('pos-reprint-btn').classList.remove('hidden');

        cart = [];
        cashRaw = '';
        selectedCartIdx = -1;
        paymentSplits = [];
        updateSplitSummaryBar();
        manualDiscountPct = 0;
        manualDiscountType = '';
        manualDiscountVal = 0;
        posPromo = { code: '', discount: 0, labels: [] };
        posLoyalty = { phone: '', points: 0, can_redeem: false, redeem: false, reward_value: 5 };
        document.getElementById('pos-customer').value = '';
        document.getElementById('pos-order-note').value = '';
        if (document.getElementById('pos-bipper-input')) document.getElementById('pos-bipper-input').value = '';
        if (document.getElementById('pos-promo-input')) document.getElementById('pos-promo-input').value = '';
        if (document.getElementById('pos-loyalty-phone')) document.getElementById('pos-loyalty-phone').value = '';
        renderCart();
        showPosSuccessBanner(
          created.id || '--',
          `${activeStaff?.name || 'POS'} • ${finalPayTitle} • ${(total + delFee).toFixed(2).replace('.', ',')} €`
        );
        showFeedback(`✓ Commande #${created.id} encaissée et envoyée en cuisine !`, 'ok');

        if (document.getElementById('pos-autoprint').checked) {
          setTimeout(() => { triggerPosPrint(); }, 200);
        }
      } catch (e) {
        const isNetErr = !navigator.onLine || e?.message === 'OFFLINE_MODE' || e instanceof TypeError || /failed to fetch|network/i.test(String(e?.message || ''));
        if (isNetErr && window.PHPosOffline) {
          try {
            const rec = await window.PHPosOffline.enqueueOfflineOrder(payload, window.PH_TENANT_ID || 'default');
            buildThermalReceipt(rec.offline_number, snapshot, total + delFee);
            document.getElementById('pos-reprint-btn').classList.remove('hidden');
            cart = []; cashRaw = ''; selectedCartIdx = -1; paymentSplits = [];
            updateSplitSummaryBar();
            renderCart();
            showPosSuccessBanner(rec.offline_number, `MODE HORS-LIGNE • ${(total + delFee).toFixed(2).replace('.', ',')} € (resync auto)`);
            showFeedback(`📶 Hors-ligne : ticket ${rec.offline_number} enregistré en local (IndexedDB) — resynchronisation auto au retour Internet.`, 'warn');
            if (document.getElementById('pos-autoprint').checked) setTimeout(() => { triggerPosPrint(); }, 200);
          } catch (idbErr) {
            showFeedback('Échec enregistrement hors-ligne : ' + idbErr.message, 'error');
          }
        } else {
          showFeedback('Échec d\'envoi commande : ' + e.message, 'error');
        }
      } finally {
        isSubmitting = false;
        btn.disabled = false;
        btn.textContent = editingExistingOrderId ? `💾 Enregistrer modifications #${editingExistingOrderId}` : '⚡ Encaisser CB Direct';
      }
    }

    async function verifyPosFiscalChain() {
      const bar = document.getElementById('pos-fiscal-status-bar');
      try {
        const res = await posFetch('/api/pos/reports/fiscal-verify');
        const d = await res.json();
        if (!res.ok) throw new Error(d.error || 'Erreur vérification fiscale');
        if (bar) {
          bar.className = d.valid
            ? 'rounded-2xl px-4 py-2.5 text-xs font-extrabold border bg-[#ECFDF5] border-[#A7F3D0] text-[#065F46] flex items-center justify-between gap-3 flex-wrap'
            : 'rounded-2xl px-4 py-2.5 text-xs font-extrabold border bg-[#FEF2F2] border-[#FECACA] text-[#991B1B] flex items-center justify-between gap-3 flex-wrap';
          bar.innerHTML = d.valid
            ? `<span>🔐 Chaîne SHA-256 INTÈGRE ✓ (${Number(d.checked_entries || 0)} écritures • Grand Total Perpétuel : ${Number(d.grand_total_ttc || 0).toFixed(2).replace('.', ',')} €)</span><span class="font-mono text-[11px]">Sceau : ${esc(d.seal_short || 'GENESIS')}</span>`
            : `<span>⚠️ ANOMALIE CHAÎNE FISCALE : ${esc(d.reason || 'Rupture détectée')}</span>`;
          bar.classList.remove('hidden');
        }
        showFeedback(d.valid ? `🔐 Intégrité SHA-256 vérifiée (${d.checked_entries} écritures, sceau ${d.seal_short}).` : ('⚠️ ' + d.reason), d.valid ? 'ok' : 'error');
      } catch (e) { showFeedback('Erreur SHA-256 : ' + e.message, 'error'); }
    }

    if (window.PHPosOffline) window.PHPosOffline.registerPosServiceWorker();

    socket.on('connect', () => {
      document.getElementById('pos-socket-dot').className = 'w-2 h-2 rounded-full bg-[#16A34A] inline-block';
      document.getElementById('pos-socket-label').textContent = 'Temps réel connecté';
      if (typeof loadPosHistory === 'function') loadPosHistory(true);
      if (typeof loadLiveOrders === 'function') loadLiveOrders();
      if (typeof loadPosTableBills === 'function') loadPosTableBills();
    });
    socket.on('disconnect', () => {
      document.getElementById('pos-socket-dot').className = 'w-2 h-2 rounded-full bg-[#D62828] inline-block';
      document.getElementById('pos-socket-label').textContent = 'Reconnexion...';
    });
    socket.on('catalog_stock_updated', (payload) => {
      if (!payload || !payload.product_id) return;
      const tid = parseInt(payload.product_id, 10);
      catalog = catalog.map(p => parseInt(p.id, 10) === tid ? { ...p, stock_status: payload.stock_status } : p);
      renderProducts();
    });
    let posAudioCtx = null;
    function unlockPosAudio() {
      try {
        if (!posAudioCtx) posAudioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (posAudioCtx.state === 'suspended') posAudioCtx.resume();
      } catch (_e) {}
    }
    document.addEventListener('pointerdown', unlockPosAudio, { once: true, passive: true });
    document.addEventListener('keydown', unlockPosAudio, { once: true, passive: true });

    let lastKioskHelpAt = 0;
    socket.on('kiosk:help', (payload) => {
      const nowMs = Date.now();
      if (nowMs - lastKioskHelpAt < 1200) return;
      lastKioskHelpAt = nowMs;
      const dev = (payload && payload.device) ? String(payload.device) : 'Borne Salle';
      const timeStr = new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      showFeedback(`Appel client depuis ${dev} (${timeStr}) : un client demande de l'aide.`, 'warn');
      try {
        unlockPosAudio();
        const ctx = posAudioCtx || new (window.AudioContext || window.webkitAudioContext)();
        [880, 1174.66, 880].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const t0 = ctx.currentTime + idx * 0.18;
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, t0);
          gain.gain.setValueAtTime(0.001, t0);
          gain.gain.exponentialRampToValueAtTime(0.22, t0 + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(t0);
          osc.stop(t0 + 0.17);
        });
      } catch (_e) {}
      let banner = document.getElementById('pos-kiosk-help-banner');
      if (!banner) {
        banner = document.createElement('div');
        banner.id = 'pos-kiosk-help-banner';
        banner.style.cssText = 'position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:120;background:#B91C1C;color:#FFFFFF;padding:12px 18px;border-radius:14px;display:flex;align-items:center;gap:14px;box-shadow:0 16px 40px rgba(0,0,0,0.32);border:2px solid #FCA5A5;font-weight:800;font-size:14px;';
        const txt = document.createElement('span');
        txt.id = 'pos-kiosk-help-text';
        const ack = document.createElement('button');
        ack.type = 'button';
        ack.textContent = "Vu / J'arrive";
        ack.style.cssText = 'background:#FFFFFF;color:#B91C1C;border:none;border-radius:10px;padding:7px 14px;font-weight:900;cursor:pointer;';
        ack.addEventListener('click', () => { banner.style.display = 'none'; });
        banner.appendChild(txt);
        banner.appendChild(ack);
        document.body.appendChild(banner);
      }
      document.getElementById('pos-kiosk-help-text').textContent = `Appel client sur ${dev} (${timeStr}) — Un client demande de l'aide`;
      banner.style.display = 'flex';
    });

    // =========================================================================
    // ONGLET « TABLES » : ADDITIONS QR CODE À ENCAISSER EN 1 CLIC
    // =========================================================================
    let posTableBills = [];

    async function loadPosTableBills() {
      try {
        const res = await posFetch('/api/pos/table-bills');
        if (!res.ok) return;
        posTableBills = await res.json();
        updateTableBillsUI();
      } catch (e) {}
    }

    function updateTableBillsUI() {
      const badge = document.getElementById('pos-tables-badge');
      if (badge) badge.textContent = String(posTableBills.length);
      const modal = document.getElementById('pos-tables-modal');
      if (modal && !modal.classList.contains('hidden')) renderTableBillsList();
    }

    function openTableBillsModal() {
      loadPosTableBills().then(renderTableBillsList);
      document.getElementById('pos-tables-modal').classList.replace('hidden', 'flex');
    }
    function closeTableBillsModal() {
      document.getElementById('pos-tables-modal').classList.replace('flex', 'hidden');
    }

    function renderTableBillsList() {
      const box = document.getElementById('pos-tables-list');
      if (!box) return;
      if (!posTableBills.length) {
        box.innerHTML = '<div class="py-12 text-center text-sm font-bold text-[#6B7280]">Aucune table en attente de règlement au comptoir.</div>';
        return;
      }
      const fmtE = (v) => Number(v || 0).toFixed(2).replace('.', ',') + ' €';
      box.innerHTML = posTableBills.map(b => {
        const paidAmt = Number(b.paidAmount || 0);
        const remAmt = b.remainingAmount !== undefined ? Number(b.remainingAmount) : Math.max(0, Number(b.total || 0) - paidAmt);
        return `
        <div class="pos-subsurface bg-[#F8FAFC] border-2 border-[#E2E8F0] rounded-2xl p-4 space-y-3">
          <div class="flex items-start justify-between gap-3">
            <div>
              <div class="flex items-center gap-2 flex-wrap">
                <span class="px-3 py-1 rounded-xl bg-[#D62828] text-[#FFFFFF] font-display text-lg font-black">TABLE ${esc(b.table_number)}</span>
                <span class="text-xs font-extrabold text-[#64748B]">Commande #${esc(b.order_id)} • ${new Date(b.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
                ${paidAmt > 0 ? `<span class="px-2 py-0.5 rounded-full bg-[#EFF6FF] text-[#1D4ED8] text-[10px] font-black">Déjà encaissé : ${fmtE(paidAmt)}</span>` : ''}
                ${Number(b.discount_amount || 0) > 0 ? `<span class="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] text-[10px] font-black">Remise -${fmtE(b.discount_amount)}</span>` : ''}
              </div>
              <div class="mt-2 flex flex-wrap gap-1.5">
                ${(b.guests || []).map(g => `<span class="px-2.5 py-0.5 rounded-full bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] text-[11px] font-extrabold">👤 ${esc(g)}</span>`).join('')}
              </div>
            </div>
            <div class="text-right shrink-0">
              <div class="text-[10px] font-bold uppercase text-[#64748B]">Reste à payer</div>
              <div class="font-display text-2xl font-black text-brand">${fmtE(remAmt)}</div>
              ${paidAmt > 0 ? `<div class="text-[10px] font-bold text-[#64748B]">Total : ${fmtE(b.total)}</div>` : ''}
            </div>
          </div>

          <div class="bg-[#FFFFFF] border border-[#E2E8F0] rounded-xl p-2.5 space-y-1.5">
            ${(b.items || []).map(it => {
              const allPaid = Number(it.paid_qty || 0) >= Number(it.quantity || 1);
              return `
              <div class="flex items-center justify-between gap-2 text-xs ${allPaid ? 'opacity-50 line-through' : ''}">
                <div class="min-w-0 flex items-center gap-1.5 flex-wrap">
                  <span class="font-extrabold">${it.quantity}x ${esc(it.name)}</span>
                  ${it.is_comped ? '<span class="px-1.5 py-0.5 rounded bg-[#DCFCE7] text-[#15803D] text-[9px] font-black">OFFERT</span>' : ''}
                  ${allPaid ? '<span class="px-1.5 py-0.5 rounded bg-[#EFF6FF] text-[#1D4ED8] text-[9px] font-black">RÉGLÉ</span>' : ''}
                  ${it.added_by ? `<span class="px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#475569] text-[10px] font-bold">par ${esc(it.added_by)}</span>` : ''}
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                  ${!allPaid ? `<button type="button" data-pos-act="table-item-comp" data-bid="${esc(b.id)}" data-uid="${esc(it.uid || '')}" title="Offrir / Facturer" class="px-1.5 py-0.5 rounded bg-[#ECFDF5] text-[#15803D] border border-[#BBF7D0] text-[10px] font-extrabold">🎁</button>` : ''}
                  <span class="font-extrabold">${fmtE(it.total)}</span>
                </div>
              </div>`;
            }).join('')}
          </div>

          <!-- Transfert de table inline -->
          <div id="transfer-box-${esc(b.id)}" class="hidden flex items-center gap-2 bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl p-2">
            <span class="text-xs font-extrabold text-[#1D4ED8]">Transférer vers Table :</span>
            <input id="transfer-inp-${esc(b.id)}" type="text" placeholder="Ex: 4" class="w-20 px-2.5 py-1 rounded-lg border border-[#93C5FD] text-xs font-black bg-[#FFFFFF]">
            <button type="button" data-pos-act="confirm-transfer" data-bid="${esc(b.id)}" class="px-3 py-1 rounded-lg bg-[#1D4ED8] text-[#FFFFFF] text-xs font-extrabold">Valider</button>
            <button type="button" data-pos-act="hide-transfer-box" data-bid="${esc(b.id)}" class="px-2 py-1 text-xs font-bold text-[#64748B]">Annuler</button>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            <button type="button" data-pos-act="open-propay-table" data-bid="${esc(b.id)}" data-tab="pay" class="py-2.5 rounded-xl bg-[#16A34A] text-[#FFFFFF] text-xs font-extrabold">💳 Encaisser / Mixte</button>
            <button type="button" data-pos-act="open-propay-table" data-bid="${esc(b.id)}" data-tab="split" class="py-2.5 rounded-xl bg-[#7E22CE] text-[#FFFFFF] text-xs font-extrabold">✂️ Partager (Split)</button>
            <button type="button" data-pos-act="add-to-table" data-bid="${esc(b.id)}" class="py-2.5 rounded-xl bg-[#111827] text-[#FFFFFF] text-xs font-extrabold">➕ Ajouter articles</button>
            <button type="button" data-pos-act="toggle-transfer-box" data-bid="${esc(b.id)}" class="py-2 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] text-xs font-extrabold">🔁 Transférer</button>
            <button type="button" data-pos-act="open-discount-table" data-bid="${esc(b.id)}" class="py-2 rounded-xl bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-xs font-extrabold">% Remise</button>
            <button type="button" data-pos-act="print-table-proforma" data-bid="${esc(b.id)}" class="py-2 rounded-xl bg-[#F1F5F9] text-[#111827] border border-[#CBD5E1] text-xs font-extrabold">🖨️ Proforma</button>
          </div>
          <div class="flex justify-end">
            <button type="button" data-pos-act="open-cancel-table" data-bid="${esc(b.id)}" class="text-[11px] font-extrabold text-[#DC2626] hover:underline">Annuler / Rembourser cette table</button>
          </div>
        </div>
      `;
      }).join('');
    }

    // =========================================================================
    // MOTEUR CAISSE PRO : MULTI-PAIEMENTS, SPLIT BILL, REMISES, TABLES & 80MM
    // =========================================================================
    let proPayCtx = null; // { mode: 'cart'|'table', billId, tab: 'pay'|'split', method, label, inputStr, cartPayments: [], splitMode, equalParts, selectedItems: Map }
    let discountTarget = { mode: 'cart', billId: '' };
    let cancelTarget = { mode: 'cart', billId: '' };

    function fmtPosEur(v) { return Number(v || 0).toFixed(2).replace('.', ',') + ' €'; }

    function handlePosPrimarySubmit() {
      if (editingExistingOrderId) {
        saveEditedOrderToServer();
        return;
      }
      if (activeTableTarget) {
        submitAddItemsToActiveTable();
        return;
      }
      payMethod = 'kiosk_nfc';
      submitPosOrder();
    }

    function startAddItemsToTable(billId) {
      const b = posTableBills.find(x => x.id === billId);
      if (!b) return;
      activeTableTarget = { id: b.id, table_number: b.table_number, order_id: b.order_id };
      closeTableBillsModal();
      switchPosMainView('register');
      const bar = document.getElementById('pos-active-table-banner');
      const lbl = document.getElementById('pos-active-table-label');
      const btn = document.getElementById('pos-submit-btn');
      if (bar && lbl) {
        lbl.textContent = `🍽️ Ajout d'articles sur TABLE ${b.table_number} (seuls les nouveaux plats partent en cuisine)`;
        bar.classList.remove('hidden');
      }
      if (btn) btn.textContent = `➕ Envoyer ajout Table ${b.table_number}`;
      showFeedback(`Sélectionnez les plats à ajouter sur la Table ${b.table_number}.`, 'ok');
    }

    function clearActiveTableTarget() {
      activeTableTarget = null;
      const bar = document.getElementById('pos-active-table-banner');
      if (bar) bar.classList.add('hidden');
      const btn = document.getElementById('pos-submit-btn');
      if (btn) btn.textContent = '⚡ Encaisser CB Direct';
    }

    async function submitAddItemsToActiveTable() {
      if (!activeTableTarget) return;
      if (!cart.length) { showFeedback('Ajoutez au moins un article à envoyer sur la table.', 'warn'); return; }
      try {
        const res = await posFetch(`/api/pos/table-bills/${encodeURIComponent(activeTableTarget.id)}/add-items`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            items: cart.map(i => ({
              product_id: i.productId,
              name: i.name,
              quantity: i.qty,
              price: i.price,
              is_comped: Boolean(i.comped),
              details: getCartItemSummaryLines(i)
            }))
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur ajout table');
        showFeedback(`✓ Nouveaux articles ajoutés à la Table ${activeTableTarget.table_number} et envoyés en cuisine (#${data.kds_order_id}) !`, 'ok');
        cart = [];
        renderCart();
        clearActiveTableTarget();
        loadPosTableBills();
      } catch (e) {
        showFeedback(e.message || 'Impossible d\'ajouter sur la table', 'error');
      }
    }

    async function confirmTransferTable(billId) {
      const inp = document.getElementById('transfer-inp-' + billId);
      const toTable = inp ? inp.value.trim() : '';
      if (!toTable) { showFeedback('Indiquez le numéro de table cible.', 'warn'); return; }
      try {
        const res = await posFetch(`/api/pos/table-bills/${encodeURIComponent(billId)}/transfer`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ to_table: toTable })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur transfert');
        showFeedback(`✓ Table ${data.from_table} transférée vers Table ${data.to_table} !`, 'ok');
        await loadPosTableBills();
        renderTableBillsList();
      } catch (e) {
        showFeedback(e.message || 'Erreur transfert', 'error');
      }
    }

    async function toggleTableItemComp(billId, itemUid) {
      try {
        const res = await posFetch(`/api/pos/table-bills/${encodeURIComponent(billId)}/discount`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ item_uid: itemUid })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur offert');
        await loadPosTableBills();
        renderTableBillsList();
        showFeedback('Article mis à jour (Offert / Facturé).', 'ok');
      } catch (e) {
        showFeedback(e.message || 'Erreur', 'error');
      }
    }

    function openDiscountModal(mode, billId) {
      discountTarget = { mode: mode || 'cart', billId: billId || '' };
      document.getElementById('pos-discount-modal').classList.replace('hidden', 'flex');
    }
    function closeDiscountModal() {
      document.getElementById('pos-discount-modal').classList.replace('flex', 'hidden');
    }
    async function applyQuickDiscount(type, value) {
      closeDiscountModal();
      if (discountTarget.mode === 'table' && discountTarget.billId) {
        try {
          const res = await posFetch(`/api/pos/table-bills/${encodeURIComponent(discountTarget.billId)}/discount`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type, value })
          });
          if (!res.ok) throw new Error('Erreur remise table');
          await loadPosTableBills();
          renderTableBillsList();
          showFeedback(value > 0 ? `Remise appliquée sur la table.` : 'Remise retirée.', 'ok');
        } catch (e) { showFeedback(e.message, 'error'); }
        return;
      }
      manualDiscountType = type;
      manualDiscountVal = Number(value || 0);
      manualDiscountPct = type === 'pct' ? manualDiscountVal : 0;
      renderCart();
      showFeedback(manualDiscountVal > 0 ? `Remise ${type === 'pct' ? '-' + manualDiscountVal + '%' : '-' + fmtPosEur(manualDiscountVal)} appliquée.` : 'Remise retirée.', 'ok');
    }

    function openCancelModal(mode, billId) {
      if (mode === 'cart' && !cart.length) { showFeedback('Le ticket est déjà vide.', 'warn'); return; }
      cancelTarget = { mode: mode || 'cart', billId: billId || '' };
      document.getElementById('pos-cancel-modal').classList.replace('hidden', 'flex');
    }
    function closeCancelModal() {
      document.getElementById('pos-cancel-modal').classList.replace('flex', 'hidden');
    }
    async function confirmCancellationWithReason(reason) {
      const customInput = document.getElementById('pos-cancel-custom-reason');
      const customReason = String(customInput?.value || '').trim();
      const effectiveReason = (reason === 'other' && customReason) ? customReason : reason;
      if (customInput) customInput.value = '';
      closeCancelModal();
      const refunded = Boolean(document.getElementById('pos-cancel-refund-cb')?.checked);
      try {
        if ((cancelTarget.mode === 'history_order' || cancelTarget.mode === 'incoming_order') && cancelTarget.billId) {
          const res = await posFetch(`/api/orders/${encodeURIComponent(cancelTarget.billId)}/cancel`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ reason_code: reason, custom_reason: customReason, reason: effectiveReason, refunded, staff_name: activeStaff?.name || 'POS' })
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || 'Erreur annulation commande');
          liveOrders = liveOrders.filter(o => Number(o.id) !== Number(cancelTarget.billId));
          renderLiveOrders();
          applyRealtimeHistoryEvent('cancelled', { id: Number(cancelTarget.billId), cancel_reason: data.reason || reason, reason: data.reason || reason });
          loadPosHistory(true);
          loadLiveOrders();
          loadPosTableBills();
          showFeedback(`✓ Commande #${cancelTarget.billId} annulée (motif : ${data.reason || reason}) et tracée dans la clôture de caisse.`, 'warn');
        } else if (cancelTarget.mode === 'table' && cancelTarget.billId) {
          const res = await posFetch(`/api/pos/table-bills/${encodeURIComponent(cancelTarget.billId)}/cancel`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ reason: effectiveReason, refunded, staff_name: activeStaff?.name || 'POS' })
          });
          if (!res.ok) throw new Error('Erreur annulation table');
          await loadPosTableBills();
          renderTableBillsList();
          loadPosHistory(true);
          showFeedback(`Table annulée (motif : ${effectiveReason}) et journalisée.`, 'warn');
        } else {
          await posFetch('/api/pos/cancellations', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ type: 'pos_ticket', amount: cartTotal(), items_count: cart.length, reason: effectiveReason, refunded, staff_name: activeStaff?.name || 'POS' })
          }).catch(() => {});
          cart = [];
          manualDiscountType = ''; manualDiscountVal = 0; manualDiscountPct = 0;
          posPromo = { code: '', discount: 0, labels: [] };
          renderCart();
          showFeedback(`Ticket annulé (motif : ${effectiveReason}) et journalisé.`, 'warn');
        }
      } catch (e) { showFeedback(e.message || 'Erreur annulation', 'error'); }
    }

    function getProPaySource() {
      if (!proPayCtx) return { total: 0, paid: 0, rem: 0, payments: [], items: [], title: '' };
      if (proPayCtx.mode === 'table') {
        const b = posTableBills.find(x => x.id === proPayCtx.billId) || proPayCtx.lastBillSnapshot;
        if (!b) return { total: 0, paid: 0, rem: 0, payments: [], items: [], title: 'Table' };
        const total = Number(b.total || 0);
        const paid = Number(b.paidAmount || 0);
        const rem = Math.max(0, Math.round((total - paid) * 100) / 100);
        return { total, paid, rem, payments: b.payments || [], items: b.items || [], title: `Table ${b.table_number} (#${b.order_id})`, bill: b };
      }
      if (proPayCtx.mode === 'incoming_order') {
        const ord = liveOrders.find(x => Number(x.id) === Number(proPayCtx.orderId)) || proPayCtx.lastOrderSnapshot;
        if (!ord) return { total: 0, paid: 0, rem: 0, payments: [], items: [], title: 'Commande' };
        const total = Math.round((Number(ord.total || 0)) * 100) / 100;
        const payments = proPayCtx.cartPayments || [];
        const paid = Math.round(payments.reduce((s, p) => s + Number(p.amount || 0), 0) * 100) / 100;
        const rem = Math.max(0, Math.round((total - paid) * 100) / 100);
        const items = (ord.line_items || []).map((li, idx) => {
          const qty = Math.max(1, Number(li.quantity || 1));
          const lineTot = Number(li.total || (Number(li.price || 0) * qty) || 0);
          return {
            uid: 'inc_' + idx,
            name: decodeEnt(li.name || 'Article'),
            quantity: qty,
            price: Math.round((lineTot / qty) * 100) / 100,
            total: Math.round(lineTot * 100) / 100,
            paid_qty: proPayCtx.cartPaidQty[idx] || 0,
            is_comped: false
          };
        });
        return { total, paid, rem, payments, items, title: `Commande #${ord.id} (${getOrderChannelLabel(ord)})`, incomingOrder: ord };
      }
      const total = cartTotal();
      const payments = proPayCtx.cartPayments || [];
      const paid = Math.round(payments.reduce((s, p) => s + Number(p.amount || 0), 0) * 100) / 100;
      const rem = Math.max(0, Math.round((total - paid) * 100) / 100);
      const items = cart.map((c, idx) => ({ uid: 'c_' + idx, name: c.name, quantity: c.qty, price: c.price, total: c.price * c.qty, paid_qty: proPayCtx.cartPaidQty[idx] || 0, is_comped: Boolean(c.comped) }));
      return { total, paid, rem, payments, items, title: `Ticket Caisse (${orderType})` };
    }

    function openProPayModal(opts) {
      const mode = opts?.mode || 'cart';
      if (mode === 'cart' && !cart.length) {
        showFeedback('Ajoutez au moins un article avant d\'encaisser.', 'warn');
        return;
      }
      if (mode === 'incoming_order') {
        const targetOrd = liveOrders.find(x => Number(x.id) === Number(opts?.orderId));
        if (!targetOrd) {
          showFeedback('Commande introuvable.', 'warn');
          return;
        }
      }
      proPayCtx = {
        mode,
        billId: opts?.billId || '',
        orderId: opts?.orderId || 0,
        lastOrderSnapshot: mode === 'incoming_order' ? liveOrders.find(x => Number(x.id) === Number(opts?.orderId)) : null,
        tab: opts?.tab || 'pay',
        method: 'cod',
        label: 'Espèces',
        inputStr: '',
        trMode: 'card',
        trPaperFace: 9,
        trPaperQty: 1,
        cartPayments: [],
        cartPaidQty: {},
        splitMode: 'equal',
        equalParts: 2,
        selectedItems: new Map(),
        pendingPaidItems: []
      };
      const src = getProPaySource();
      document.getElementById('pro-pay-title').textContent = '💳 Encaissement — ' + src.title;
      switchProPayTab(proPayCtx.tab);
      const initMeth = opts?.initialMethod || 'cod';
      const initLabels = { cod: 'Espèces', kiosk_nfc: 'CB / TPE', contactless: 'Sans contact', ticket_resto: 'Ticket Restaurant', check: 'Chèque', voucher: 'Avoir / Fidélité' };
      selectProPayMethod(initMeth, initLabels[initMeth] || 'Espèces');
      if (initMeth !== 'ticket_resto') {
        ppSetExact();
      }
      document.getElementById('pos-pro-pay-modal').classList.replace('hidden', 'flex');
    }
    function closeProPayModal() {
      ppResetTpeUi();
      document.getElementById('pos-pro-pay-modal').classList.replace('flex', 'hidden');
    }

    function ppResetTpeUi() {
      if (proPayCtx) proPayCtx.activeTpePaymentId = '';
      const st = document.getElementById('pp-tpe-status');
      const sendBtn = document.getElementById('pp-tpe-send-btn');
      const chkBtn = document.getElementById('pp-tpe-check-btn');
      const canBtn = document.getElementById('pp-tpe-cancel-btn');
      if (st) st.textContent = 'Prêt à transmettre le montant au lecteur de carte';
      if (sendBtn) { sendBtn.disabled = false; sendBtn.textContent = 'Envoyer au TPE'; }
      if (chkBtn) chkBtn.classList.add('hidden');
      if (canBtn) canBtn.classList.add('hidden');
    }

    async function ppSendToTpe() {
      if (!proPayCtx) return;
      const src = getProPaySource();
      const amt = ppParseInput() || src.rem;
      if (!(amt > 0)) {
        showFeedback('Montant invalide pour envoi au TPE.', 'warn');
        return;
      }
      const st = document.getElementById('pp-tpe-status');
      const sendBtn = document.getElementById('pp-tpe-send-btn');
      const chkBtn = document.getElementById('pp-tpe-check-btn');
      const canBtn = document.getElementById('pp-tpe-cancel-btn');
      if (sendBtn) { sendBtn.disabled = true; sendBtn.textContent = 'Envoi en cours...'; }
      if (st) st.textContent = `Transmission de ${fmtPosEur(amt)} au terminal CB...`;
      try {
        const res = await posFetch('/api/tpe/payments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            amount_eur: Math.round(amt * 100) / 100,
            amount_cents: Math.round(amt * 100),
            order_id: proPayCtx.orderId || 0,
            currency: 'eur',
            reference: proPayCtx.orderId ? ('POS-' + proPayCtx.orderId) : ('POS-' + Date.now()),
            description: src.title || 'Encaissement POS'
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'TPE non configuré (configurez-le dans WordPress > Réglages).');
        const p = data.payment || {};
        proPayCtx.activeTpePaymentId = p.payment_id || p.id || '';
        if (p.status === 'succeeded') {
          if (st) st.textContent = `Paiement validé sur TPE (${p.provider || 'lecteur'}) — ${fmtPosEur(amt)}`;
          showFeedback(`Paiement TPE validé (${fmtPosEur(amt)})`, 'ok');
          proPayCtx.inputStr = amt.toFixed(2).replace('.', ',');
          await ppRecordPayment();
          return;
        }
        if (st) st.textContent = `En attente de présentation de la carte sur le TPE (${p.provider || 'terminal'})...`;
        if (sendBtn) { sendBtn.disabled = false; sendBtn.textContent = 'Renvoyer au TPE'; }
        if (chkBtn) chkBtn.classList.remove('hidden');
        if (canBtn) canBtn.classList.remove('hidden');
      } catch (err) {
        if (st) st.textContent = err.message || 'Impossible de joindre le TPE.';
        if (sendBtn) { sendBtn.disabled = false; sendBtn.textContent = 'Envoyer au TPE'; }
        showFeedback(err.message || 'Erreur TPE', 'error');
      }
    }

    async function ppCheckTpeStatus() {
      if (!proPayCtx || !proPayCtx.activeTpePaymentId) return;
      const st = document.getElementById('pp-tpe-status');
      try {
        const res = await posFetch('/api/tpe/payments/' + encodeURIComponent(proPayCtx.activeTpePaymentId));
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Statut TPE indisponible.');
        const p = data.payment || {};
        if (p.status === 'succeeded') {
          if (st) st.textContent = 'Paiement accepté sur le TPE. Clôture du ticket...';
          showFeedback('Paiement TPE confirmé', 'ok');
          await ppRecordPayment();
        } else {
          if (st) st.textContent = `Statut terminal : ${p.status || 'en attente'}`;
        }
      } catch (err) {
        showFeedback(err.message || 'Erreur vérification TPE', 'error');
      }
    }

    async function ppCancelTpe() {
      if (!proPayCtx || !proPayCtx.activeTpePaymentId) return;
      try {
        await posFetch('/api/tpe/payments/' + encodeURIComponent(proPayCtx.activeTpePaymentId) + '/cancel', { method: 'POST' });
        showFeedback('Demande annulée sur le TPE', 'warn');
        ppResetTpeUi();
      } catch (err) {
        showFeedback(err.message || 'Erreur annulation TPE', 'error');
      }
    }

    function switchProPayTab(tab) {
      if (!proPayCtx) return;
      proPayCtx.tab = tab;
      document.getElementById('pp-pane-pay').classList.toggle('hidden', tab !== 'pay');
      document.getElementById('pp-pane-split').classList.toggle('hidden', tab !== 'split');
      document.getElementById('pp-tab-pay').className = tab === 'pay' ? 'flex-1 py-2.5 rounded-xl bg-[#111827] text-[#FFFFFF] text-xs font-extrabold' : 'flex-1 py-2.5 rounded-xl bg-[#F1F5F9] text-[#475569] text-xs font-extrabold';
      document.getElementById('pp-tab-split').className = tab === 'split' ? 'flex-1 py-2.5 rounded-xl bg-[#7E22CE] text-[#FFFFFF] text-xs font-extrabold' : 'flex-1 py-2.5 rounded-xl bg-[#F1F5F9] text-[#475569] text-xs font-extrabold';
      if (tab === 'split') ppRenderSplitUI();
      ppRefreshDisplay();
    }

    function selectProPayMethod(method, label) {
      if (!proPayCtx) return;
      const prevMethod = proPayCtx.method;
      proPayCtx.method = method;
      proPayCtx.label = label;
      document.querySelectorAll('.pp-method-btn').forEach(b => {
        const active = b.getAttribute('data-pp-method') === method;
        b.className = active
          ? (method === 'ticket_resto'
              ? 'pp-method-btn py-2.5 px-2 rounded-xl border-2 border-[#7E22CE] bg-[#FAF5FF] text-[#6B21A8] text-xs font-extrabold'
              : 'pp-method-btn py-2.5 px-2 rounded-xl border-2 border-[#16A34A] bg-[#DCFCE7] text-[#15803D] text-xs font-extrabold')
          : 'pp-method-btn py-2.5 px-2 rounded-xl border-2 border-[#E2E8F0] bg-[#F8FAFC] text-[#111827] text-xs font-extrabold';
      });
      const trPanel = document.getElementById('pp-tr-panel');
      if (trPanel) trPanel.classList.toggle('hidden', method !== 'ticket_resto');
      const tpePanel = document.getElementById('pp-tpe-panel');
      const isCard = (method === 'kiosk_nfc' || method === 'contactless');
      if (tpePanel) {
        tpePanel.classList.toggle('hidden', !isCard);
        if (!isCard) ppResetTpeUi();
      }

      if (method === 'ticket_resto') {
        // Ne JAMAIS solder toute la commande automatiquement au clic sur Ticket Restaurant :
        // Ouvre la saisie du montant TR (Carte TR par défaut à 0,00 € prêt à saisir, ou Tickets Papier valeur × quantité)
        ppSetTrMode(proPayCtx.trMode || 'card', true);
      } else if (prevMethod === 'ticket_resto' || !proPayCtx.inputStr) {
        ppSetExact();
      } else {
        ppRefreshDisplay();
      }
    }

    function ppSetTrMode(mode, resetCardInput = false) {
      if (!proPayCtx) return;
      proPayCtx.trMode = mode === 'paper' ? 'paper' : 'card';
      const cardBtn = document.getElementById('pp-tr-mode-card');
      const paperBtn = document.getElementById('pp-tr-mode-paper');
      const cardBox = document.getElementById('pp-tr-card-box');
      const paperBox = document.getElementById('pp-tr-paper-box');
      if (cardBtn) cardBtn.className = proPayCtx.trMode === 'card' ? 'px-3 py-1.5 rounded-lg bg-[#7E22CE] text-[#FFFFFF] text-xs font-extrabold' : 'px-3 py-1.5 rounded-lg text-[#6B21A8] text-xs font-extrabold';
      if (paperBtn) paperBtn.className = proPayCtx.trMode === 'paper' ? 'px-3 py-1.5 rounded-lg bg-[#7E22CE] text-[#FFFFFF] text-xs font-extrabold' : 'px-3 py-1.5 rounded-lg text-[#6B21A8] text-xs font-extrabold';
      if (cardBox) cardBox.classList.toggle('hidden', proPayCtx.trMode !== 'card');
      if (paperBox) paperBox.classList.toggle('hidden', proPayCtx.trMode !== 'paper');

      if (proPayCtx.trMode === 'card') {
        proPayCtx.label = 'Carte Ticket Restaurant';
        if (resetCardInput) {
          proPayCtx.inputStr = '';
        }
        ppRefreshDisplay();
      } else {
        ppUpdateTrPaperCalc();
      }
    }

    function ppSetTrCardQuick(val) {
      if (!proPayCtx) return;
      const src = getProPaySource();
      const targetAmt = val === 'rem' ? Math.min(25, src.rem) : Number(val || 25);
      proPayCtx.trMode = 'card';
      proPayCtx.label = 'Carte Ticket Restaurant';
      proPayCtx.inputStr = Math.max(0, Math.round(targetAmt * 100) / 100).toFixed(2).replace('.', ',');
      ppRefreshDisplay();
    }

    function ppSetTrPaperFace(faceVal) {
      if (!proPayCtx) return;
      const v = Math.max(0.5, Math.round((Number(faceVal) || 9) * 100) / 100);
      proPayCtx.trPaperFace = v;
      const customInp = document.getElementById('pp-tr-paper-custom');
      if (customInp && [8, 9, 10, 11].includes(v)) customInp.value = '';
      document.querySelectorAll('.pp-tr-face-btn').forEach(btn => {
        const bFace = Number(btn.getAttribute('data-tr-face'));
        btn.className = (bFace === v)
          ? 'pp-tr-face-btn py-2 rounded-xl bg-[#7E22CE] border-2 border-[#7E22CE] text-xs font-black text-[#FFFFFF]'
          : 'pp-tr-face-btn py-2 rounded-xl bg-[#FFFFFF] border-2 border-[#D8B4FE] text-xs font-black text-[#6B21A8]';
      });
      ppUpdateTrPaperCalc();
    }

    function ppSetTrPaperCustomFace(rawVal) {
      if (!proPayCtx) return;
      const v = parseFloat(String(rawVal || '').replace(',', '.'));
      if (!(v > 0)) return;
      proPayCtx.trPaperFace = Math.round(v * 100) / 100;
      document.querySelectorAll('.pp-tr-face-btn').forEach(btn => {
        btn.className = 'pp-tr-face-btn py-2 rounded-xl bg-[#FFFFFF] border-2 border-[#D8B4FE] text-xs font-black text-[#6B21A8]';
      });
      ppUpdateTrPaperCalc();
    }

    function ppChangeTrPaperQty(delta) {
      if (!proPayCtx) return;
      proPayCtx.trPaperQty = Math.max(1, Math.min(30, (proPayCtx.trPaperQty || 1) + Number(delta || 0)));
      ppUpdateTrPaperCalc();
    }

    function ppUpdateTrPaperCalc() {
      if (!proPayCtx) return;
      const face = Math.max(0.5, Number(proPayCtx.trPaperFace || 9));
      const qty = Math.max(1, parseInt(proPayCtx.trPaperQty || 1, 10) || 1);
      const totalTr = Math.round(face * qty * 100) / 100;
      const qtyEl = document.getElementById('pp-tr-paper-qty');
      if (qtyEl) qtyEl.textContent = String(qty);
      const calcEl = document.getElementById('pp-tr-paper-calc');
      if (calcEl) calcEl.textContent = `${qty} × ${fmtPosEur(face)} = ${fmtPosEur(totalTr)}`;
      proPayCtx.label = `Ticket Restaurant Papier (${qty}x ${fmtPosEur(face)})`;
      proPayCtx.inputStr = totalTr.toFixed(2).replace('.', ',');
      ppRefreshDisplay();
    }

    function ppParseInput() {
      const s = String(proPayCtx?.inputStr || '').replace(',', '.');
      const v = parseFloat(s);
      return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) / 100 : 0;
    }
    function ppKey(k) {
      if (!proPayCtx) return;
      if (k === ',' && (proPayCtx.inputStr.includes(',') || proPayCtx.inputStr.includes('.'))) return;
      proPayCtx.inputStr = (proPayCtx.inputStr === '0' && k !== ',') ? k : (proPayCtx.inputStr + k);
      if (proPayCtx.method === 'ticket_resto' && proPayCtx.trMode === 'card') {
        proPayCtx.label = 'Carte Ticket Restaurant';
      }
      ppRefreshDisplay();
    }
    function ppBackspace() {
      if (!proPayCtx) return;
      proPayCtx.inputStr = proPayCtx.inputStr.slice(0, -1);
      ppRefreshDisplay();
    }
    function ppClearInput() {
      if (!proPayCtx) return;
      proPayCtx.inputStr = '';
      proPayCtx.pendingPaidItems = [];
      ppRefreshDisplay();
    }
    function ppAddBill(val) {
      if (!proPayCtx) return;
      const next = Math.round((ppParseInput() + Number(val)) * 100) / 100;
      proPayCtx.inputStr = next.toFixed(2).replace('.', ',');
      ppRefreshDisplay();
    }
    function ppSetExact() {
      if (!proPayCtx) return;
      const src = getProPaySource();
      if (proPayCtx.method === 'ticket_resto' && proPayCtx.trMode === 'card') {
        const capped = Math.min(25, src.rem);
        proPayCtx.inputStr = capped.toFixed(2).replace('.', ',');
      } else {
        proPayCtx.inputStr = src.rem.toFixed(2).replace('.', ',');
      }
      ppRefreshDisplay();
    }

    function ppRefreshDisplay() {
      if (!proPayCtx) return;
      const src = getProPaySource();
      const entered = ppParseInput();
      const isTr = proPayCtx.method === 'ticket_resto';
      const isTrOver = isTr && entered > src.rem + 0.005 && src.rem > 0;
      const change = (proPayCtx.method === 'cod' && entered > src.rem) ? Math.round((entered - src.rem) * 100) / 100 : 0;

      document.getElementById('pp-kpi-total').textContent = fmtPosEur(src.total);
      document.getElementById('pp-kpi-paid').textContent = fmtPosEur(src.paid);
      document.getElementById('pp-kpi-rem').textContent = fmtPosEur(src.rem);
      document.getElementById('pp-kpi-change').textContent = isTr ? '0,00 €' : fmtPosEur(change);
      document.getElementById('pp-input-display').textContent = fmtPosEur(entered);

      const changeSub = document.getElementById('pp-kpi-change-sub');
      const trNotice = document.getElementById('pp-tr-nochange-notice');
      if (changeSub) changeSub.classList.toggle('hidden', !isTr);
      if (trNotice) {
        trNotice.classList.toggle('hidden', !isTrOver);
        if (isTrOver) {
          trNotice.textContent = `⚖️ Ticket Restaurant de ${fmtPosEur(entered)} pour ${fmtPosEur(src.rem)} restant : 0,00 € à rendre (pas de rendu monnaie sur Ticket Restaurant) — la commande est soldée à 0,00 €.`;
        }
      }

      const partialBanner = document.getElementById('pp-partial-rem-banner');
      const partialText = document.getElementById('pp-partial-rem-text');
      if (partialBanner && partialText) {
        const hasPartial = src.paid > 0.005 && src.rem > 0.005;
        partialBanner.classList.toggle('hidden', !hasPartial);
        if (hasPartial) {
          partialText.textContent = `Reste à payer : ${fmtPosEur(src.rem)}`;
        }
      }

      const trRemBtn = document.getElementById('pp-tr-card-rem-btn');
      if (trRemBtn) {
        const capRem = Math.min(25, src.rem);
        trRemBtn.textContent = src.rem <= 25
          ? `Reste à payer (${fmtPosEur(src.rem)})`
          : `Reste plafonné (${fmtPosEur(capRem)})`;
      }

      const recBtn = document.getElementById('pp-record-btn');
      if (recBtn) {
        const applied = Math.min(entered, src.rem);
        if (!(entered > 0)) {
          recBtn.textContent = isTr
            ? 'Saisissez ou choisissez le montant Ticket Restaurant à débiter'
            : 'Saisissez un montant à encaisser';
        } else if (applied >= src.rem - 0.005 && src.rem > 0) {
          recBtn.textContent = isTrOver
            ? `✓ Solder à 0,00 € avec ${fmtPosEur(entered)} (${proPayCtx.label} — 0,00 € à rendre)`
            : `✓ Clôturer et encaisser ${fmtPosEur(applied)} (${proPayCtx.label})`;
        } else {
          const nextRem = Math.max(0, Math.round((src.rem - applied) * 100) / 100);
          recBtn.textContent = `✓ Enregistrer règlement partiel ${fmtPosEur(applied)} (${proPayCtx.label}) — Reste à payer : ${fmtPosEur(nextRem)}`;
        }
      }
      const histWrap = document.getElementById('pp-payments-history-wrap');
      const histEl = document.getElementById('pp-payments-history');
      if (src.payments.length > 0) {
        histWrap.classList.remove('hidden');
        histEl.innerHTML = src.payments.map((p, idx) => `
          <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] text-xs font-bold">
            <span>${esc(p.label || p.method)}${p.change > 0 ? ` <span class="text-[#15803D]">(reçu ${fmtPosEur(p.tendered)}, rendu ${fmtPosEur(p.change)})</span>` : (p.method === 'ticket_resto' && p.tendered > p.amount + 0.005 ? ` <span class="text-[#7E22CE]">(reçu ${fmtPosEur(p.tendered)} • 0,00 € à rendre)</span>` : '')}</span>
            <span class="flex items-center gap-2">
              <strong class="text-[#111827]">${fmtPosEur(p.amount)}</strong>
              ${(proPayCtx.mode === 'cart' || proPayCtx.mode === 'incoming_order') ? `<button type="button" data-pos-act="pp-remove-pay" data-idx="${idx}" class="text-[#DC2626] font-black">&times;</button>` : ''}
            </span>
          </div>
        `).join('');
      } else {
        histWrap.classList.add('hidden');
      }
    }

    function ppRemoveCartPayment(idx) {
      if (!proPayCtx || (proPayCtx.mode !== 'cart' && proPayCtx.mode !== 'incoming_order')) return;
      proPayCtx.cartPayments.splice(idx, 1);
      if (proPayCtx.method === 'ticket_resto') ppRefreshDisplay();
      else ppSetExact();
    }

    async function ppRecordPayment() {
      if (!proPayCtx) return;
      const src = getProPaySource();
      const entered = ppParseInput();
      if (!(entered > 0)) { showFeedback('Saisissez un montant supérieur à 0 €.', 'warn'); return; }
      const applied = Math.min(entered, src.rem);
      const isTr = proPayCtx.method === 'ticket_resto';
      const isTrOver = isTr && entered > src.rem + 0.005;
      // Règle légale : aucun rendu monnaie sur Ticket Restaurant (change = 0)
      const change = (proPayCtx.method === 'cod' && entered > src.rem) ? Math.round((entered - src.rem) * 100) / 100 : 0;

      if (proPayCtx.mode === 'table') {
        try {
          const res = await posFetch(`/api/pos/table-bills/${encodeURIComponent(proPayCtx.billId)}/pay`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              method: proPayCtx.method,
              label: proPayCtx.label,
              amount: applied,
              tendered: entered,
              change,
              paid_items: proPayCtx.pendingPaidItems || [],
              staff_name: activeStaff?.name || 'POS'
            })
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Erreur règlement table');
          proPayCtx.lastBillSnapshot = data.bill;
          proPayCtx.pendingPaidItems = [];
          await loadPosTableBills();
          renderTableBillsList();
          loadPosHistory(true);
          if (data.bill.status === 'paid') {
            closeProPayModal();
            printProReceipt80mm({
              title: `TICKET TABLE ${data.bill.table_number} (#${data.bill.order_id})`,
              isProforma: false,
              items: data.bill.items,
              subtotal: data.bill.subtotal,
              discount: data.bill.discount_amount,
              total: data.bill.total,
              payments: data.bill.payments
            });
            const trOverMsg = isTrOver ? ' • 0,00 € à rendre (pas de rendu monnaie sur Ticket Restaurant)' : '';
            showFeedback(`✓ Table ${data.bill.table_number} soldée et libérée !${change > 0 ? ' Rendu monnaie : ' + fmtPosEur(change) : trOverMsg}`, 'ok');
          } else {
            if (isTr) {
              proPayCtx.inputStr = '';
              ppRefreshDisplay();
            } else {
              ppSetExact();
            }
            showFeedback(`✓ Règlement partiel de ${fmtPosEur(applied)} (${proPayCtx.label}) enregistré. Reste à payer : ${fmtPosEur(data.bill.remainingAmount)}.`, 'ok');
          }
        } catch (e) {
          showFeedback(e.message || 'Erreur encaissement', 'error');
        }
        return;
      }

      // Mode Caisse Comptoir ('cart') ou Commande entrante ('incoming_order')
      const currentLabel = proPayCtx.label;
      proPayCtx.cartPayments.push({
        method: proPayCtx.method,
        label: currentLabel,
        amount: applied,
        tendered: entered,
        change
      });
      (proPayCtx.pendingPaidItems || []).forEach(pi => {
        const idx = parseInt(String(pi.uid).replace(/^(c_|inc_)/, ''), 10);
        if (!Number.isNaN(idx)) proPayCtx.cartPaidQty[idx] = (proPayCtx.cartPaidQty[idx] || 0) + (pi.qty || 1);
      });
      proPayCtx.pendingPaidItems = [];
      const after = getProPaySource();

      if (after.rem <= 0.005) {
        const finalPayments = [...proPayCtx.cartPayments];
        if (proPayCtx.mode === 'incoming_order') {
          const isMixed = finalPayments.length > 1;
          const finalMethod = isMixed ? 'mixed' : finalPayments[0].method;
          const finalTitle = isMixed
            ? finalPayments.map(p => `${p.label} (${fmtPosEur(p.amount)})`).join(' + ')
            : finalPayments[0].label;
          closeProPayModal();
          await settleIncomingOrder(proPayCtx.orderId, finalMethod, finalTitle, src.total, finalPayments);
          if (isTrOver) {
            showFeedback(`✓ Commande #${proPayCtx.orderId} soldée à 0,00 € ! 0,00 € à rendre (pas de rendu monnaie sur Ticket Restaurant).`, 'ok');
          } else if (change > 0) {
            showFeedback(`✓ Commande #${proPayCtx.orderId} soldée ! Monnaie à rendre : ${fmtPosEur(change)}`, 'ok');
          }
          return;
        }
        paymentSplits = finalPayments.map(p => ({
          method: p.method,
          label: p.label,
          amount: p.amount,
          tendered: p.tendered,
          change: p.change
        }));
        payMethod = finalPayments.length > 1 ? 'mixed' : finalPayments[0].method;
        closeProPayModal();
        await submitPosOrder();
        if (isTrOver) {
          showFeedback(`✓ Ticket soldé à 0,00 € ! 0,00 € à rendre (pas de rendu monnaie sur Ticket Restaurant).`, 'ok');
        } else if (change > 0) {
          showFeedback(`✓ Ticket soldé ! Monnaie à rendre : ${fmtPosEur(change)}`, 'ok');
        }
      } else {
        if (isTr) {
          proPayCtx.inputStr = '';
          ppRefreshDisplay();
        } else {
          ppSetExact();
        }
        showFeedback(`✓ Règlement partiel de ${fmtPosEur(applied)} (${currentLabel}) enregistré. Reste à payer : ${fmtPosEur(after.rem)}.`, 'ok');
      }
    }

    function ppSetSplitMode(m) {
      if (!proPayCtx) return;
      proPayCtx.splitMode = m;
      ['equal', 'items', 'custom'].forEach(k => {
        document.getElementById('pp-split-' + k + '-box').classList.toggle('hidden', k !== m);
        document.getElementById('pp-split-mode-' + k).className = k === m
          ? 'py-2 rounded-xl bg-[#7E22CE] text-[#FFFFFF] text-xs font-extrabold'
          : 'py-2 rounded-xl bg-[#F1F5F9] text-[#475569] text-xs font-extrabold';
      });
      ppRenderSplitUI();
    }
    function ppSelectEqualParts(n) {
      if (!proPayCtx) return;
      proPayCtx.equalParts = Math.max(2, Math.min(20, parseInt(n, 10) || 2));
      const inp = document.getElementById('pp-equal-custom-n');
      if (inp) inp.value = proPayCtx.equalParts;
      ppRenderSplitUI();
    }
    function ppRenderSplitUI() {
      if (!proPayCtx) return;
      const src = getProPaySource();
      const share = Math.round((src.rem / Math.max(2, proPayCtx.equalParts)) * 100) / 100;
      const eqEl = document.getElementById('pp-equal-share-val');
      if (eqEl) eqEl.textContent = fmtPosEur(share);
      const listEl = document.getElementById('pp-split-items-list');
      if (listEl) {
        let selTot = 0;
        listEl.innerHTML = src.items.map(it => {
          const remQty = Math.max(0, Number(it.quantity || 1) - Number(it.paid_qty || 0));
          const checked = proPayCtx.selectedItems.has(it.uid) && remQty > 0;
          const unitP = it.is_comped ? 0 : (Number(it.total || 0) / Math.max(1, Number(it.quantity || 1)));
          if (checked) selTot += unitP * remQty;
          return `
            <label class="flex items-center justify-between gap-2 p-2.5 rounded-xl border ${remQty === 0 ? 'bg-[#F8FAFC] border-[#E2E8F0] opacity-50' : (checked ? 'bg-[#FAF5FF] border-[#7E22CE]' : 'bg-[#FFFFFF] border-[#E2E8F0] cursor-pointer')}">
              <span class="flex items-center gap-2 text-xs font-extrabold">
                <input type="checkbox" ${remQty === 0 ? 'disabled' : ''} ${checked ? 'checked' : ''} data-pos-change="pp-toggle-split-item" data-uid="${esc(it.uid)}" data-qty="${remQty}" class="w-4 h-4 accent-[#7E22CE]">
                <span>${remQty > 0 ? remQty + 'x ' : ''}${esc(it.name)} ${remQty === 0 ? '(Réglé)' : ''}</span>
              </span>
              <span class="text-xs font-black text-[#6B21A8]">${fmtPosEur(unitP * remQty)}</span>
            </label>
          `;
        }).join('');
        document.getElementById('pp-split-items-total').textContent = fmtPosEur(selTot);
      }
    }
    function ppToggleSplitItem(uid, qty) {
      if (!proPayCtx) return;
      if (proPayCtx.selectedItems.has(uid)) proPayCtx.selectedItems.delete(uid);
      else proPayCtx.selectedItems.set(uid, qty);
      ppRenderSplitUI();
    }
    function ppApplyEqualShareToPay() {
      if (!proPayCtx) return;
      const src = getProPaySource();
      const share = Math.round((src.rem / Math.max(2, proPayCtx.equalParts)) * 100) / 100;
      proPayCtx.inputStr = share.toFixed(2).replace('.', ',');
      proPayCtx.pendingPaidItems = [];
      switchProPayTab('pay');
    }
    function ppApplySelectedItemsToPay() {
      if (!proPayCtx) return;
      const src = getProPaySource();
      let tot = 0;
      const picked = [];
      src.items.forEach(it => {
        if (proPayCtx.selectedItems.has(it.uid)) {
          const q = proPayCtx.selectedItems.get(it.uid);
          const unitP = it.is_comped ? 0 : (Number(it.total || 0) / Math.max(1, Number(it.quantity || 1)));
          tot += unitP * q;
          picked.push({ uid: it.uid, qty: q });
        }
      });
      if (!(tot > 0)) { showFeedback('Cochez au moins un article à régler.', 'warn'); return; }
      proPayCtx.inputStr = (Math.round(tot * 100) / 100).toFixed(2).replace('.', ',');
      proPayCtx.pendingPaidItems = picked;
      proPayCtx.selectedItems.clear();
      switchProPayTab('pay');
    }
    function ppApplyCustomAmountToPay() {
      if (!proPayCtx) return;
      const v = parseFloat(document.getElementById('pp-split-custom-amt')?.value || '0');
      if (!(v > 0)) { showFeedback('Saisissez un montant libre valide.', 'warn'); return; }
      proPayCtx.inputStr = (Math.round(v * 100) / 100).toFixed(2).replace('.', ',');
      proPayCtx.pendingPaidItems = [];
      switchProPayTab('pay');
    }

    function printProPayProforma() {
      const src = getProPaySource();
      printProReceipt80mm({
        title: src.title,
        isProforma: true,
        items: src.items,
        subtotal: src.bill ? src.bill.subtotal : cartSubtotal(),
        discount: src.bill ? src.bill.discount_amount : cartDiscountAmount(),
        total: src.total,
        payments: src.payments
      });
    }

    function printTableProforma80mm(billId) {
      const b = posTableBills.find(x => x.id === billId);
      if (!b) return;
      printProReceipt80mm({
        title: `TABLE ${b.table_number} (#${b.order_id})`,
        isProforma: true,
        items: b.items || [],
        subtotal: b.subtotal ?? b.total,
        discount: b.discount_amount || 0,
        total: b.total,
        payments: b.payments || []
      });
    }

    function printProReceipt80mm({ title, isProforma, isDuplicate, isKitchenBon, items, subtotal, discount, total, payments }) {
      const wl = window.pizzaHubBranding || { brand_name: 'Napoli Crust', address: '' };
      const ttc = Math.max(0, Number(total || 0));
      const ht = Math.round((ttc / 1.10) * 100) / 100;
      const tva = Math.round((ttc - ht) * 100) / 100;
      const paidTotal = (payments || []).reduce((s, p) => s + Number(p.amount || 0), 0);
      const rem = Math.max(0, Math.round((ttc - paidTotal) * 100) / 100);
      const el = document.getElementById('pos-thermal-receipt');
      if (isKitchenBon) {
        el.innerHTML = `
          <div style="text-align:center;border-bottom:2px dashed #000;padding-bottom:6px;margin-bottom:8px;">
            <div style="font-size:13px;font-weight:900;">*** DUPLICATA BON CUISINE ***</div>
            <div style="font-size:18px;font-weight:900;margin:3px 0;">${esc(title)}</div>
            <div style="font-size:11px;">${new Date().toLocaleString('fr-FR')}</div>
          </div>
          ${(items || []).map(i => `
            <div style="margin-bottom:8px;padding-bottom:6px;border-bottom:1px dotted #000;">
              <div style="font-size:16px;font-weight:900;">${i.quantity || i.qty || 1}x ${esc(i.name)}</div>
              ${(Array.isArray(i.details) && i.details.length) ? `<div style="font-size:12px;font-weight:800;margin-top:2px;">  + ${esc(i.details.join(' / '))}</div>` : ''}
            </div>
          `).join('')}
        `;
        try { window.print(); } catch (e) {}
        return;
      }
      el.innerHTML = `
        <div style="text-align:center;border-bottom:1px dashed #000;padding-bottom:6px;margin-bottom:6px;">
          <div style="font-size:16px;font-weight:900;">${esc(wl.brand_name)}</div>
          ${wl.address ? `<div style="font-size:10px;">${esc(wl.address)}</div>` : ''}
          ${isDuplicate ? `<div style="font-size:12px;font-weight:900;margin-top:3px;">*** DUPLICATA ***</div>` : ''}
          <div style="font-size:15px;font-weight:900;margin:4px 0;">${isProforma ? 'ADDITION PROFORMA' : 'TICKET DE CAISSE'}</div>
          <div style="font-size:12px;font-weight:800;">${esc(title)}</div>
          <div style="font-size:10px;">${new Date().toLocaleString('fr-FR')}</div>
        </div>
        ${(items || []).map(i => `
          <div style="margin-bottom:3px;">
            <div style="display:flex;justify-content:space-between;"><span>${i.quantity || i.qty || 1}x ${esc(i.name)}${i.is_comped || i.comped ? ' (OFFERT)' : ''}</span><span>${Number(i.total || 0).toFixed(2)} €</span></div>
            ${(Array.isArray(i.details) && i.details.length) ? `<div style="font-size:10px;color:#333;">  ${esc(i.details.join(' • '))}</div>` : ''}
          </div>
        `).join('')}
        ${Number(discount || 0) > 0 ? `<div style="display:flex;justify-content:space-between;margin-top:4px;font-weight:700;"><span>Remise</span><span>-${Number(discount).toFixed(2)} €</span></div>` : ''}
        <div style="border-top:1px dashed #000;margin-top:6px;padding-top:6px;font-size:11px;">
          <div style="display:flex;justify-content:space-between;"><span>Total HT</span><span>${ht.toFixed(2)} €</span></div>
          <div style="display:flex;justify-content:space-between;"><span>TVA (10,0%)</span><span>${tva.toFixed(2)} €</span></div>
          <div style="display:flex;justify-content:space-between;font-weight:900;font-size:14px;margin-top:3px;"><span>TOTAL TTC</span><span>${ttc.toFixed(2)} €</span></div>
        </div>
        ${(payments || []).length ? `
          <div style="border-top:1px dashed #000;margin-top:6px;padding-top:6px;font-size:11px;">
            <div style="font-weight:800;margin-bottom:2px;">Règlements :</div>
            ${payments.map(p => `<div style="display:flex;justify-content:space-between;"><span>${esc(p.label || p.method)}</span><span>${Number(p.amount || 0).toFixed(2)} €</span></div>${p.change > 0 ? `<div style="display:flex;justify-content:space-between;font-size:10px;"><span>  Rendu monnaie</span><span>${Number(p.change).toFixed(2)} €</span></div>` : ''}`).join('')}
          </div>
        ` : ''}
        ${isProforma && rem > 0 ? `<div style="text-align:center;margin-top:6px;font-weight:900;font-size:12px;">RESTE À PAYER : ${rem.toFixed(2)} €</div>` : ''}
        <div style="text-align:center;margin-top:8px;font-size:10px;">${isProforma ? 'Document non fiscal — Avant règlement' : (isDuplicate ? '*** DUPLICATA CLIENT ***' : 'Merci de votre visite !')}</div>
      `;
      try { window.print(); } catch (e) {}
    }

    async function settleTableBill(billId, method, title) {
      try {
        const res = await posFetch(`/api/pos/table-bills/${encodeURIComponent(billId)}/settle`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ payment_method: method, payment_method_title: title, staff_name: activeStaff?.name || 'POS' })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erreur règlement');
        posTableBills = posTableBills.filter(b => b.id !== billId);
        updateTableBillsUI();
        renderTableBillsList();
        showFeedback(`Table ${data.bill?.table_number || ''} encaissée (${title}) et ajoutée au Z du jour !`, 'ok');
      } catch (e) {
        showFeedback(e.message || 'Erreur encaissement table', 'error');
      }
    }

    function loadTableBillToSplit(billId) {
      const b = posTableBills.find(x => x.id === billId);
      if (!b) return;
      const tot = Number(b.total || 0);
      const half = (tot / 2).toFixed(2).replace('.', ',');
      const third = (tot / 3).toFixed(2).replace('.', ',');
      showFeedback(`Table ${b.table_number} (${tot.toFixed(2).replace('.', ',')} €) — ÷2 : ${half} €/pers • ÷3 : ${third} €/pers. Encaissez avec les boutons ci-dessous.`, 'ok');
    }

    // =========================================================================
    // ONGLET PRINCIPAL « COMMANDES (BORNE & WEB) » EN TEMPS RÉEL
    // =========================================================================
    let liveOrders = [];
    let settlingOrderId = null;

    function switchPosMainView(view) {
      const regView = document.getElementById('pos-register-view');
      const ordView = document.getElementById('pos-orders-view');
      const histView = document.getElementById('pos-history-view');
      const cashView = document.getElementById('pos-cash-view');
      const bReg = document.getElementById('pos-nav-register');
      const bOrd = document.getElementById('pos-nav-orders');
      const bHist = document.getElementById('pos-nav-history');
      const bCash = document.getElementById('pos-nav-cash');
      const isOrders = view === 'orders';
      const isHistory = view === 'history';
      const isCash = view === 'cash';
      const isReg = !isOrders && !isHistory && !isCash;
      if (regView) regView.classList.toggle('hidden', !isReg);
      if (ordView) ordView.classList.toggle('hidden', !isOrders);
      if (histView) histView.classList.toggle('hidden', !isHistory);
      if (cashView) cashView.classList.toggle('hidden', !isCash);
      const actCls = 'px-3 py-1.5 rounded-lg bg-[#111827] text-[#FFFFFF] text-xs font-extrabold flex items-center gap-1.5';
      const inactCls = 'px-3 py-1.5 rounded-lg text-[#334155] hover:bg-white text-xs font-extrabold flex items-center gap-1.5';
      if (bReg) bReg.className = isReg ? actCls : inactCls;
      if (bOrd) bOrd.className = isOrders ? actCls : inactCls;
      if (bHist) bHist.className = isHistory ? actCls : inactCls;
      if (bCash) bCash.className = isCash ? actCls : inactCls;
      if (isOrders) loadLiveOrders();
      if (isHistory) loadPosHistory(true);
      if (isCash) loadPosCashView();
    }

    // =========================================================================
    // ONGLET « HISTORIQUE DU JOUR » INTERACTIF (DUPLICATA 80MM, RECOMMANDER, ANNULER)
    // =========================================================================
    let posHistoryOrders = [];
    let posHistoryFilter = 'all';
    let selectedHistoryOrderId = null;
    let historySilentRefreshTimer = null;

    function refreshPosHistorySummaryDOM() {
      const paidList = posHistoryOrders.filter(o => o.status === 'paid');
      const inProgList = posHistoryOrders.filter(o => o.status === 'in_progress');
      const cancelledList = posHistoryOrders.filter(o => o.status === 'cancelled');
      const totalCa = Math.round(paidList.reduce((s, o) => s + Number(o.total || 0), 0) * 100) / 100;

      const badge = document.getElementById('pos-history-badge');
      if (badge) {
        badge.textContent = `${posHistoryOrders.length} • ${totalCa.toFixed(2).replace('.', ',')} €`;
      }
      const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v || 0); };
      setTxt('hist-cnt-all', posHistoryOrders.length);
      setTxt('hist-cnt-paid', paidList.length);
      setTxt('hist-cnt-prog', inProgList.length);
      setTxt('hist-cnt-canc', cancelledList.length);
    }

    function normalizeOrderForPosHistory(raw, existing = null) {
      if (!raw) return existing;
      const ord = raw.order && typeof raw.order === 'object' ? { ...raw.order, ...raw } : raw;
      const numId = Number(ord.id || ord.order_id || existing?.id || 0);
      if (!numId) return existing;

      const createdIso = ord.created_at || ord.date_created || existing?.created_at || new Date().toISOString();
      const tableNum = String(ord.table_number ?? ord.bill?.table_number ?? existing?.table_number ?? '').replace(/^TABLE\s*/i, '').trim();
      const rawCh = String(ord.channel || ord.order_channel || existing?.channel || '').toUpperCase();
      const channel = tableNum
        ? 'TABLE'
        : (rawCh.includes('TABLE') ? 'TABLE' : (rawCh.includes('BORNE') || rawCh.includes('KIOSK') ? 'BORNE' : (rawCh.includes('POS') || rawCh.includes('CAISSE') ? 'CAISSE' : (existing?.channel || 'SITE'))));
      const channelLabel = tableNum ? `TABLE ${tableNum}` : (ord.channel_label || existing?.channel_label || channel);

      let items = Array.isArray(ord.items) ? ord.items : (Array.isArray(ord.bill?.items) ? ord.bill.items : null);
      if (!items && Array.isArray(ord.line_items)) {
        items = ord.line_items.map(li => {
          const qty = Math.max(1, parseInt(li.quantity || 1, 10) || 1);
          const tot = Math.round((parseFloat(li.total ?? (Number(li.price || 0) * qty)) || 0) * 100) / 100;
          const unitP = Math.round((parseFloat(li.price ?? (tot / qty)) || 0) * 100) / 100;
          const details = [li.menu_tier, li.size, li.crust, li.cooking, li.note].filter(Boolean);
          return {
            product_id: Number(li.product_id || 0),
            name: decodeEnt(li.name || 'Article'),
            quantity: qty,
            price: unitP,
            total: tot,
            is_comped: tot === 0 && unitP === 0,
            details
          };
        });
      }
      if (!items) items = existing?.items || [];

      const subtotal = Math.round((Number(ord.subtotal ?? ord.bill?.subtotal ?? existing?.subtotal ?? items.reduce((s, i) => s + Number(i.total || 0), 0))) * 100) / 100;
      const discountAmount = Math.round((Number(ord.discount_amount ?? ord.bill?.discount_amount ?? existing?.discount_amount ?? 0)) * 100) / 100;
      const total = Math.round((Number(ord.total ?? ord.bill?.total ?? existing?.total ?? Math.max(0, subtotal - discountAmount))) * 100) / 100;

      let status = existing?.status || 'in_progress';
      if (ord.status === 'cancelled' || ord.status === 'refunded' || ord.payment_status === 'cancelled' || ord.bill?.status === 'cancelled') {
        status = 'cancelled';
      } else if (ord.status === 'paid' || ord.payment_status === 'paid' || ord.set_paid === true || ord.bill?.status === 'paid' || ord.status === 'completed') {
        status = 'paid';
      } else if (ord.status === 'in_progress' || ord.payment_status === 'unpaid') {
        status = 'in_progress';
      }

      const rawPayments = Array.isArray(ord.payments) ? ord.payments : (Array.isArray(ord.payment_splits) ? ord.payment_splits : (Array.isArray(ord.bill?.payments) ? ord.bill.payments : null));
      const payments = rawPayments
        ? rawPayments.map(p => ({
            method: p.method || 'cb',
            label: p.label || (p.method === 'cod' ? 'Espèces' : (p.method === 'ticket_resto' ? 'Ticket Restaurant' : (p.method === 'contactless' ? 'Sans contact' : 'CB / TPE'))),
            amount: Math.round((Number(p.amount || 0)) * 100) / 100,
            tendered: Math.round((Number(p.tendered ?? p.amount ?? 0)) * 100) / 100,
            change: Math.round((Number(p.change || 0)) * 100) / 100
          }))
        : (existing?.payments || []);

      return {
        id: numId,
        order_number: String(ord.order_number || ord.number || existing?.order_number || numId),
        created_at: createdIso,
        time_label: existing?.time_label || new Date(createdIso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }),
        channel,
        channel_label: channelLabel,
        table_number: tableNum,
        customer_name: String(ord.customer_name || ord.billing?.first_name || existing?.customer_name || (tableNum ? `Table ${tableNum}` : 'Client')),
        service: String(ord.service || (ord.billing?.last_name || '').replace(/[\[\]]/g, '').trim() || existing?.service || (tableNum ? `TABLE ${tableNum}` : 'SUR PLACE')),
        status,
        kds_stage: String(ord.kds_stage || ord.stage || existing?.kds_stage || 'prep'),
        cancel_reason: String(ord.cancel_reason || ord.reason || existing?.cancel_reason || ''),
        subtotal,
        discount_amount: discountAmount,
        total,
        payment_method_title: String(ord.payment_method_title || ord.bill?.payment_method_title || existing?.payment_method_title || ''),
        payments,
        items
      };
    }

    function scheduleSilentHistoryRefresh() {
      if (historySilentRefreshTimer) clearTimeout(historySilentRefreshTimer);
      historySilentRefreshTimer = setTimeout(() => {
        loadPosHistory(true);
      }, 180);
    }

    function applyRealtimeHistoryEvent(eventType, payload) {
      if (!payload) return;
      const numId = Number(payload.id || payload.order_id || payload.order?.id || payload.bill?.order_id || 0);
      if (numId > 0) {
        const idx = posHistoryOrders.findIndex(o => Number(o.id) === numId);
        const existing = idx >= 0 ? posHistoryOrders[idx] : null;
        const patched = normalizeOrderForPosHistory(payload, existing);
        if (patched) {
          if (eventType === 'paid') patched.status = 'paid';
          if (eventType === 'cancelled') {
            patched.status = 'cancelled';
            patched.cancel_reason = String(payload.cancel_reason || payload.reason || patched.cancel_reason || 'Annulée');
            patched.kds_stage = 'completed';
          }
          if (idx >= 0) {
            posHistoryOrders[idx] = patched;
          } else {
            posHistoryOrders.unshift(patched);
          }
          if (!selectedHistoryOrderId) selectedHistoryOrderId = patched.id;
          refreshPosHistorySummaryDOM();
          renderPosHistoryList();
          renderPosHistoryDetail();
        }
      }
      scheduleSilentHistoryRefresh();
    }

    async function loadPosHistory(silent = false) {
      try {
        const dateInp = document.getElementById('pos-hist-date');
        if (dateInp && !dateInp.value) {
          const now = new Date();
          const yyyy = now.getFullYear();
          const mm = String(now.getMonth() + 1).padStart(2, '0');
          const dd = String(now.getDate()).padStart(2, '0');
          dateInp.value = `${yyyy}-${mm}-${dd}`;
        }
        const dateParam = dateInp && dateInp.value ? `&date=${encodeURIComponent(dateInp.value)}` : '';
        const tid = encodeURIComponent(window.PH_TENANT_ID || new URLSearchParams(window.location.search).get('tenant') || 'default');
        const res = await posFetch(`/api/orders/history?tenant=${tid}${dateParam}`);
        if (!res.ok) return;
        const data = await res.json();
        posHistoryOrders = Array.isArray(data.orders) ? data.orders : [];
        const sum = data.summary || {};
        const badge = document.getElementById('pos-history-badge');
        if (badge) {
          badge.textContent = `${sum.total_orders || 0} • ${Number(sum.total_ca || 0).toFixed(2).replace('.', ',')} €`;
        }
        const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v || 0); };
        setTxt('hist-cnt-all', sum.total_orders || 0);
        setTxt('hist-cnt-paid', sum.paid_orders || 0);
        setTxt('hist-cnt-prog', sum.in_progress_orders || 0);
        setTxt('hist-cnt-canc', sum.cancelled_orders || 0);

        if (selectedHistoryOrderId && !posHistoryOrders.some(o => Number(o.id) === Number(selectedHistoryOrderId))) {
          selectedHistoryOrderId = posHistoryOrders[0]?.id || null;
        } else if (!selectedHistoryOrderId && posHistoryOrders.length > 0) {
          selectedHistoryOrderId = posHistoryOrders[0].id;
        }
        renderPosHistoryList();
        renderPosHistoryDetail();
      } catch (e) {}
    }

    function setPosHistoryFilter(f) {
      posHistoryFilter = f;
      document.querySelectorAll('.pos-hist-fbtn').forEach(b => {
        const active = b.getAttribute('data-hist-filter') === f;
        b.className = active
          ? 'pos-hist-fbtn px-3 py-1.5 rounded-xl bg-[#111827] text-[#FFFFFF] text-xs font-extrabold'
          : 'pos-hist-fbtn px-3 py-1.5 rounded-xl bg-[#FFFFFF] border border-[#E2E8F0] text-[#334155] text-xs font-extrabold';
      });
      renderPosHistoryList();
    }

    function getFilteredHistoryOrders() {
      const q = (document.getElementById('pos-hist-search')?.value || '').trim().toLowerCase();
      return posHistoryOrders.filter(o => {
        if (posHistoryFilter !== 'all' && o.status !== posHistoryFilter) return false;
        if (q) {
          const hay = `#${o.order_number} ${o.id} ${o.channel_label} ${o.table_number ? 'table ' + o.table_number : ''} ${o.customer_name} ${(o.items || []).map(i => i.name).join(' ')}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
    }

    function selectPosHistoryOrder(id) {
      selectedHistoryOrderId = Number(id);
      renderPosHistoryList();
      renderPosHistoryDetail();
    }

    function renderPosHistoryList() {
      const listEl = document.getElementById('pos-hist-list');
      if (!listEl) return;
      const list = getFilteredHistoryOrders();
      if (!list.length) {
        listEl.innerHTML = '<div class="pos-surface bg-[#FFFFFF] border border-[#E2E8F0] rounded-2xl p-8 text-center text-xs font-bold text-[#6B7280]">Aucune commande trouvée pour ce filtre.</div>';
        return;
      }
      const chBadge = (o) => {
        if (o.channel === 'TABLE') return `<span class="px-2 py-0.5 rounded bg-[#FEF3C7] text-[#92400E] text-[10px] font-black">🍽️ ${esc(o.channel_label)}</span>`;
        if (o.channel === 'BORNE') return `<span class="px-2 py-0.5 rounded bg-[#F3E8FF] text-[#6B21A8] text-[10px] font-black">🖥️ BORNE</span>`;
        if (o.channel === 'CAISSE') return `<span class="px-2 py-0.5 rounded bg-[#ECFDF5] text-[#047857] text-[10px] font-black">💳 CAISSE</span>`;
        return `<span class="px-2 py-0.5 rounded bg-[#EFF6FF] text-[#1D4ED8] text-[10px] font-black">🌐 SITE</span>`;
      };
      const stBadge = (o) => {
        if (o.status === 'paid') return `<span class="px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#166534] text-[10px] font-black">✓ PAYÉE</span>`;
        if (o.status === 'cancelled') return `<span class="px-2 py-0.5 rounded-full bg-[#FEE2E2] text-[#991B1B] text-[10px] font-black">✕ ANNULÉE</span>`;
        return `<span class="px-2 py-0.5 rounded-full bg-[#FFEDD5] text-[#C2410C] text-[10px] font-black">⏳ EN COURS</span>`;
      };
      listEl.innerHTML = list.map(o => {
        const active = Number(o.id) === Number(selectedHistoryOrderId);
        return `
          <div data-pos-act="select-history" data-oid="${o.id}" class="pos-surface rounded-2xl p-3.5 border-2 cursor-pointer transition ${active ? 'bg-[#FFFFFF] border-[#D62828] shadow-md' : 'bg-[#FFFFFF] border-[#E2E8F0] hover:border-[#CBD5E1]'}">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="font-display text-lg font-black">#${esc(o.order_number)}</span>
                ${chBadge(o)}
                ${stBadge(o)}
              </div>
              <span class="font-display text-lg font-black ${o.status === 'cancelled' ? 'line-through text-[#94A3B8]' : 'text-[#111827]'}">${fmtPosEur(o.total)}</span>
            </div>
            <div class="mt-1.5 flex items-center justify-between text-[11px] font-semibold text-[#64748B]">
              <span>${esc(o.time_label)} &bull; ${esc(o.customer_name)}</span>
              <span>${(o.items || []).reduce((s, i) => s + (i.quantity || 1), 0)} art.</span>
            </div>
          </div>
        `;
      }).join('');
    }

    function renderPosHistoryDetail() {
      const box = document.getElementById('pos-hist-detail');
      if (!box) return;
      const ord = posHistoryOrders.find(o => Number(o.id) === Number(selectedHistoryOrderId));
      if (!ord) {
        box.innerHTML = '<div class="py-16 text-center text-xs font-bold text-[#6B7280]">Sélectionnez une commande à gauche pour afficher son détail et les actions.</div>';
        return;
      }
      const stBanner = ord.status === 'cancelled'
        ? `<div class="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2 text-xs font-extrabold text-[#991B1B]">✕ Commande annulée / remboursée — Motif : ${esc(ord.cancel_reason || 'Non précisé')}</div>`
        : (ord.status === 'paid'
          ? `<div class="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3.5 py-2 text-xs font-extrabold text-[#065F46]">✓ Commande réglée (${esc(ord.payment_method_title || 'Payée')})</div>`
          : `<div class="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] px-3.5 py-2 text-xs font-extrabold text-[#92400E]">⏳ Commande en cours (${esc(ord.kds_stage || 'prep')})</div>`);

      box.innerHTML = `
        <div class="space-y-4">
          <div class="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
            <div>
              <div class="flex items-center gap-2 flex-wrap">
                <span class="font-display text-2xl font-black">Commande #${esc(ord.order_number)}</span>
                <span class="px-2.5 py-0.5 rounded-lg bg-[#111827] text-[#FFFFFF] text-xs font-extrabold">${esc(ord.channel_label)}</span>
              </div>
              <div class="text-xs font-semibold text-[#64748B] mt-1">
                ${esc(ord.time_label)} &bull; Client : <strong>${esc(ord.customer_name)}</strong> &bull; Service : ${esc(ord.service)}
              </div>
            </div>
            <div class="text-right">
              <div class="text-[10px] font-extrabold uppercase text-[#64748B]">Total TTC</div>
              <div class="font-display text-2xl font-black text-brand">${fmtPosEur(ord.total)}</div>
            </div>
          </div>

          ${stBanner}

          <div>
            <div class="text-[11px] font-extrabold uppercase text-[#64748B] mb-2">Détail des articles (${(ord.items || []).length})</div>
            <div class="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 space-y-2 max-h-60 overflow-y-auto">
              ${(ord.items || []).map(it => `
                <div class="pb-2 border-b border-[#E2E8F0] last:border-0 last:pb-0">
                  <div class="flex items-center justify-between text-xs font-extrabold">
                    <span>${it.quantity}x ${esc(it.name)} ${it.is_comped ? '<span class="px-1.5 py-0.5 rounded bg-[#DCFCE7] text-[#15803D] text-[9px]">OFFERT</span>' : ''}</span>
                    <span>${fmtPosEur(it.total)}</span>
                  </div>
                  ${(it.details && it.details.length) ? `<div class="text-[11px] font-semibold text-[#64748B] mt-0.5">${esc(it.details.join(' • '))}</div>` : ''}
                </div>
              `).join('')}
            </div>
          </div>

          <div class="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 space-y-1 text-xs">
            <div class="flex justify-between font-semibold text-[#64748B]"><span>Sous-total</span><span>${fmtPosEur(ord.subtotal)}</span></div>
            ${ord.discount_amount > 0 ? `<div class="flex justify-between font-bold text-[#15803D]"><span>Remise appliquée</span><span>-${fmtPosEur(ord.discount_amount)}</span></div>` : ''}
            <div class="flex justify-between font-black text-sm text-[#111827] pt-1 border-t border-[#E2E8F0]"><span>Total TTC</span><span>${fmtPosEur(ord.total)}</span></div>
            ${(ord.payments && ord.payments.length) ? `
              <div class="pt-2 mt-1 border-t border-[#E2E8F0] space-y-1">
                <div class="text-[10px] font-extrabold uppercase text-[#64748B]">Ventilation des paiements</div>
                ${ord.payments.map(p => `<div class="flex justify-between font-bold"><span>${esc(p.label)}</span><span>${fmtPosEur(p.amount)}${p.change > 0 ? ` (rendu ${fmtPosEur(p.change)})` : ''}</span></div>`).join('')}
              </div>
            ` : ''}
          </div>
        </div>

        <div class="pt-4 mt-4 border-t border-[#E2E8F0] space-y-2">
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
            ${ord.status !== 'cancelled' ? `
              <button type="button" data-pos-act="edit-order" data-oid="${ord.id}" class="py-3 px-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-[#FFFFFF] text-xs font-extrabold flex items-center justify-center gap-1.5">
                ✏️ Modifier la commande
              </button>
            ` : ''}
            <button type="button" data-pos-act="reprint-receipt" data-oid="${ord.id}" class="py-3 px-3 rounded-xl bg-[#111827] hover:bg-[#1E293B] text-[#FFFFFF] text-xs font-extrabold flex items-center justify-center gap-1.5">
              🖨️ Duplicata 80mm
            </button>
            <button type="button" data-pos-act="reprint-proforma" data-oid="${ord.id}" class="py-3 px-3 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#111827] border border-[#CBD5E1] text-xs font-extrabold flex items-center justify-center gap-1.5">
              🧾 Note Proforma
            </button>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button type="button" data-pos-act="reprint-kitchen" data-oid="${ord.id}" class="py-2.5 px-3 rounded-xl bg-[#F8FAFC] hover:bg-[#E2E8F0] text-[#111827] border border-[#CBD5E1] text-xs font-extrabold">
              👨‍🍳 Bon cuisine
            </button>
            <button type="button" data-pos-act="reorder-history" data-oid="${ord.id}" class="py-2.5 px-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] text-xs font-extrabold">
              🔁 Recommander
            </button>
            ${ord.status !== 'cancelled' ? `
              <button type="button" data-pos-act="open-cancel-history" data-oid="${ord.id}" class="py-2.5 px-3 rounded-xl bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#DC2626] border border-[#FECACA] text-xs font-extrabold">
                ✕ Annuler / Rembourser
              </button>
            ` : ''}
          </div>
        </div>
      `;
    }

    async function reprintHistoryOrderReceipt(orderId) {
      const ord = posHistoryOrders.find(o => Number(o.id) === Number(orderId));
      if (!ord) return;
      let dupNum = 1;
      try {
        const res = await posFetch(`/api/pos/orders/${encodeURIComponent(ord.id)}/duplicate`, { method: 'POST' });
        const d = await res.json().catch(() => ({}));
        if (d && d.duplicate_number) dupNum = d.duplicate_number;
      } catch (e) {}
      printProReceipt80mm({
        title: `DUPLICATA N°${dupNum} — COMMANDE #${ord.order_number} (${ord.channel_label})`,
        isProforma: false,
        isDuplicate: true,
        items: ord.items,
        subtotal: ord.subtotal,
        discount: ord.discount_amount,
        total: ord.total,
        payments: ord.payments
      });
      showFeedback(`Duplicata N°${dupNum} de la commande #${ord.order_number} envoyé à l'impression.`, 'ok');
    }

    function printHistoryProforma(orderId) {
      const ord = posHistoryOrders.find(o => Number(o.id) === Number(orderId));
      if (!ord) return;
      printProReceipt80mm({
        title: `NOTE PROFORMA — COMMANDE #${ord.order_number}`,
        isProforma: true,
        items: ord.items,
        subtotal: ord.subtotal,
        discount: ord.discount_amount,
        total: ord.total,
        payments: []
      });
      showFeedback(`Note Proforma de la commande #${ord.order_number} générée.`, 'ok');
    }

    function reprintHistoryKitchenBon(orderId) {
      const ord = posHistoryOrders.find(o => Number(o.id) === Number(orderId));
      if (!ord) return;
      posFetch(`/api/orders/${encodeURIComponent(ord.id)}/print`, { method: 'POST' }).catch(() => {});
      printProReceipt80mm({
        title: `BON #${ord.order_number} — ${ord.channel_label}`,
        isKitchenBon: true,
        items: ord.items,
        total: ord.total
      });
      showFeedback(`Bon cuisine de la commande #${ord.order_number} réimprimé.`, 'ok');
    }

    function reorderFromHistory(orderId) {
      const ord = posHistoryOrders.find(o => Number(o.id) === Number(orderId));
      if (!ord || !Array.isArray(ord.items)) return;
      const normStr = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
      let addedCount = 0;
      const skipped86 = [];
      ord.items.forEach(it => {
        const liveProd = catalog.find(p => Number(p.id) === Number(it.product_id) || normStr(p.name) === normStr(it.name));
        if (liveProd && liveProd.stock_status === 'outofstock') {
          skipped86.push(it.name);
          return;
        }
        const unitPrice = Number(it.price || (liveProd ? liveProd.price : 0)) || 0;
        cart.push({
          productId: liveProd ? liveProd.id : (it.product_id || 0),
          name: it.name,
          price: unitPrice,
          origPrice: unitPrice,
          basePrice: unitPrice,
          qty: Math.max(1, parseInt(it.quantity, 10) || 1),
          skip_oven: liveProd ? isSkipOven(liveProd) : false,
          menu_tier: it.menu_tier || '',
          bundle_name: it.bundle_name || '',
          size: it.size || '',
          base: it.base || '',
          crust: it.crust || '',
          cooking: it.cooking || '',
          menu_side: it.menu_side || '',
          menu_drink: it.menu_drink || '',
          included_sauce: it.included_sauce || '',
          extras: Array.isArray(it.extras) ? [...it.extras] : [],
          removals: Array.isArray(it.removals) ? [...it.removals] : [],
          note: it.note || '',
          details: Array.isArray(it.details) ? [...it.details] : [],
          comped: false,
          catColor: liveProd ? getProductCatMeta(liveProd).color : '#D62828'
        });
        addedCount++;
      });
      renderCart();
      switchPosMainView('register');
      if (skipped86.length > 0) {
        showFeedback(`✓ ${addedCount} article(s) rechargé(s) dans le panier (ignoré(s) car en rupture Ruptures de stock : ${skipped86.join(', ')}).`, 'warn');
      } else {
        showFeedback(`✓ Commande #${ord.order_number} dupliquée dans le panier (${addedCount} article(s)) !`, 'ok');
      }
    }

    function isOrderUnpaid(o) {
      if (!o) return false;
      if (o.status === 'cancelled' || o.lifecycle_status === 'CANCELLED') return false;
      if (o.lifecycle_status === 'AWAITING_PAYMENT' || o.kds_stage === 'awaiting_payment') return true;
      if (o.payment_status === 'paid') return false;
      if (o.payment_status === 'unpaid') return true;
      const pm = String(o.payment_method || '').toLowerCase();
      if (pm === 'cod' || pm === 'cash' || pm === 'table_counter') return !o.date_paid;
      return false;
    }

    function getOrderChannelLabel(o) {
      if (o.order_channel) return o.order_channel;
      if (o.table_number) return `Table ${o.table_number}`;
      const ln = String(o.billing?.last_name || '');
      if (/table\s+\S+/i.test(ln)) return ln.replace(/[\[\]]/g, '').trim();
      const fn = String(o.billing?.first_name || '').toLowerCase();
      if (fn.includes('borne')) return 'Borne';
      return 'Web';
    }

    async function loadLiveOrders() {
      try {
        const res = await posFetch('/api/orders?include_awaiting=1');
        if (!res.ok) return;
        const arr = await res.json();
        liveOrders = Array.isArray(arr) ? arr : [];
        renderLiveOrders();
      } catch (e) {}
    }

    function renderLiveOrders() {
      const unpaid = liveOrders.filter(isOrderUnpaid);
      const paid = liveOrders.filter(o => !isOrderUnpaid(o) && o.status !== 'cancelled' && o.lifecycle_status !== 'CANCELLED');

      const topBadge = document.getElementById('pos-unpaid-orders-badge');
      if (topBadge) {
        topBadge.textContent = String(unpaid.length);
        topBadge.className = unpaid.length > 0
          ? 'px-1.5 py-0.5 rounded-full bg-[#EA580C] text-[#FFFFFF] text-[10px] font-black leading-none animate-pulse'
          : 'px-1.5 py-0.5 rounded-full bg-[#94A3B8] text-[#FFFFFF] text-[10px] font-black leading-none';
      }
      const uCnt = document.getElementById('pos-orders-unpaid-count');
      if (uCnt) uCnt.textContent = `${unpaid.length} commande${unpaid.length > 1 ? 's' : ''} en attente d'encaissement (non envoyée en cuisine)`;
      const pCnt = document.getElementById('pos-orders-paid-count');
      if (pCnt) pCnt.textContent = `${paid.length} commande${paid.length > 1 ? 's' : ''}`;

      const uGrid = document.getElementById('pos-orders-unpaid-grid');
      const pGrid = document.getElementById('pos-orders-paid-grid');
      if (!uGrid || !pGrid) return;

      const buildItemsList = (o) => (o.line_items || []).map(li => `
        <div class="flex justify-between gap-2 text-xs">
          <span class="font-bold truncate"><strong class="text-brand">${li.quantity}x</strong> ${esc(decodeEnt(li.name))}</span>
          <span class="font-extrabold shrink-0">${Number(li.total || li.price || 0).toFixed(2).replace('.', ',')} €</span>
        </div>
      `).join('');

      if (!unpaid.length) {
        uGrid.innerHTML = '<div class="col-span-full bg-[#FFFFFF] border border-[#E2E8F0] rounded-2xl p-6 text-center text-xs font-bold text-[#6B7280]">Aucune commande Borne / Comptoir en attente d\'encaissement.</div>';
      } else {
        uGrid.innerHTML = unpaid.map(o => {
          const ch = getOrderChannelLabel(o);
          const tot = Number(o.total || 0);
          const isPickerOpen = settlingOrderId === Number(o.id);
          return `
            <div data-awaiting-card="${o.id}" class="pos-surface bg-[#FFFFFF] border-2 border-[#EA580C] rounded-2xl p-4 shadow-sm flex flex-col justify-between gap-3">
              <div class="space-y-2.5">
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <div class="flex items-center gap-1.5 flex-wrap">
                      <span class="font-display text-2xl font-black leading-none">#${o.id}</span>
                      <span class="px-2.5 py-0.5 rounded-full bg-[#EA580C] text-[#FFFFFF] text-[10px] font-black uppercase">À ENCAISSER • HORS CUISINE</span>
                      <span class="px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#334155] text-[10px] font-extrabold uppercase">${esc(ch)}</span>
                    </div>
                    <div class="text-xs font-bold text-[#64748B] mt-1">${esc(o.billing?.first_name || 'Client')} • ${new Date(o.date_created || Date.now()).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</div>
                  </div>
                  <div class="font-display text-2xl font-black text-[#EA580C] shrink-0">${tot.toFixed(2).replace('.', ',')} €</div>
                </div>
                <div class="bg-[#FFF7ED] border border-[#FED7AA] rounded-xl p-2.5 space-y-1 max-h-36 overflow-y-auto">
                  ${buildItemsList(o)}
                </div>
                <div class="flex items-center gap-1.5 bg-[#FEFCE8] border border-[#FDE68A] rounded-xl px-2.5 py-1.5">
                  <span class="text-[11px] font-extrabold text-[#92400E] shrink-0">🔔 Bipeur :</span>
                  <input id="await-bip-${o.id}" type="text" value="${esc(pendingAwaitBuzzer[o.id] ?? o.bipper_number ?? '')}" data-await-bip-oid="${o.id}" placeholder="N° palet (ex: 12)" class="flex-1 min-w-0 bg-white border border-[#FCD34D] rounded-lg px-2 py-1 text-xs font-bold outline-none">
                  <button type="button" data-pos-action="auto-bip-await" data-order-id="${o.id}" class="px-2 py-1 rounded-lg bg-[#F59E0B] hover:bg-[#D97706] text-white text-[10px] font-black cursor-pointer shrink-0">Auto</button>
                  <button type="button" data-pos-action="grid-bip-await" data-order-id="${o.id}" class="px-2 py-1 rounded-lg bg-white border border-[#F59E0B] text-[#92400E] text-[10px] font-black cursor-pointer shrink-0">Grille</button>
                </div>
              </div>
              <div class="space-y-2 pt-1">
                ${isPickerOpen ? `
                  <div class="text-[10px] font-extrabold uppercase text-[#64748B]">Encaisser &amp; Envoyer en cuisine :</div>
                  <div class="grid grid-cols-3 gap-1.5">
                    <button type="button" data-pos-action="pay-modal" data-order-id="${o.id}" data-method="cod" class="py-2.5 rounded-xl bg-[#16A34A] text-[#FFFFFF] text-xs font-extrabold">💵 Espèces</button>
                    <button type="button" data-pos-action="pay-quick-cb" data-order-id="${o.id}" data-total="${tot}" class="py-2.5 rounded-xl bg-[#111827] text-[#FFFFFF] text-xs font-extrabold">💳 CB Direct</button>
                    <button type="button" data-pos-action="pay-modal" data-order-id="${o.id}" data-method="ticket_resto" class="py-2.5 rounded-xl bg-[#7E22CE] text-[#FFFFFF] text-xs font-extrabold">🍽️ T. Resto</button>
                  </div>
                ` : `
                  <button type="button" data-pos-action="pay-open-picker" data-order-id="${o.id}" class="w-full py-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-[#FFFFFF] font-display text-sm font-black shadow-sm">
                    ✅ Encaisser &amp; Envoyer en cuisine (${tot.toFixed(2).replace('.', ',')} €)
                  </button>
                `}
                <div class="grid grid-cols-3 gap-1.5">
                  <button type="button" data-pos-action="pay-modal" data-order-id="${o.id}" data-method="cod" class="py-2 rounded-xl bg-[#F0FDF4] text-[#15803D] border border-[#BBF7D0] text-[11px] font-extrabold">💳 Mixte / Split</button>
                  <button type="button" data-pos-action="edit-order" data-order-id="${o.id}" class="py-2 rounded-xl bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] text-[11px] font-extrabold">✏️ Modifier</button>
                  <button type="button" data-pos-action="cancel-order" data-order-id="${o.id}" class="py-2 rounded-xl bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA] text-[11px] font-extrabold">✕ Annuler</button>
                </div>
              </div>
            </div>
          `;
        }).join('');
      }

      if (!paid.length) {
        pGrid.innerHTML = '<div class="col-span-full bg-[#FFFFFF] border border-[#E2E8F0] rounded-2xl p-6 text-center text-xs font-bold text-[#6B7280]">Aucune commande active en cuisine.</div>';
      } else {
        pGrid.innerHTML = paid.map(o => {
          const ch = getOrderChannelLabel(o);
          const tot = Number(o.total || 0);
          return `
            <div class="pos-surface bg-[#FFFFFF] border border-[#CBD5E1] rounded-2xl p-4 shadow-xs flex flex-col justify-between gap-3">
              <div class="space-y-2">
                <div class="flex items-start justify-between gap-2">
                  <div>
                    <div class="flex items-center gap-1.5 flex-wrap">
                      <span class="font-display text-xl font-black leading-none">#${o.id}</span>
                      <span class="px-2.5 py-0.5 rounded-full bg-[#DCFCE7] text-[#166534] text-[10px] font-black uppercase">✓ EN CUISINE (${esc((o.kds_stage || 'prep').toUpperCase())})</span>
                      <span class="px-2 py-0.5 rounded-full bg-[#F1F5F9] text-[#334155] text-[10px] font-extrabold uppercase">${esc(ch)}</span>
                      ${o.bipper_number ? `<span class="px-2.5 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] border border-[#F59E0B] text-[10px] font-black uppercase">🔔 BIPEUR #${esc(o.bipper_number)}${o.buzzer_rang_at ? ' ✓' : ''}</span>` : ''}
                      ${o.revision > 1 ? `<span class="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] text-[10px] font-black uppercase">MODIFIÉ v${o.revision}</span>` : ''}
                    </div>
                    <div class="text-xs font-bold text-[#64748B] mt-1">${esc(o.billing?.first_name || 'Client')} • ${new Date(o.date_created || Date.now()).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</div>
                  </div>
                  <div class="font-display text-xl font-black text-[#16A34A] shrink-0">${tot.toFixed(2).replace('.', ',')} €</div>
                </div>
                <div class="bg-[#F8FAFC] border border-[#E2E8F0] rounded-xl p-2.5 space-y-1 max-h-32 overflow-y-auto">
                  ${buildItemsList(o)}
                </div>
              </div>
              <div class="grid ${o.bipper_number ? 'grid-cols-4' : 'grid-cols-3'} gap-1.5">
                ${o.bipper_number ? `<button type="button" data-pos-action="ring-buzzer" data-order-id="${o.id}" class="py-2 rounded-xl bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#92400E] border border-[#F59E0B] text-[11px] font-extrabold cursor-pointer">🔔 ${o.buzzer_rang_at ? 'Relancer' : 'Biper'}</button>` : ''}
                <button type="button" data-pos-action="edit-order" data-order-id="${o.id}" class="py-2 rounded-xl bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] border border-[#BFDBFE] text-[11px] font-extrabold">✏️ Modifier</button>
                <button type="button" data-pos-action="print-order" data-order-id="${o.id}" class="py-2 rounded-xl bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#111827] text-[11px] font-extrabold">🖨️ Ticket</button>
                <button type="button" data-pos-action="cancel-order" data-order-id="${o.id}" class="py-2 rounded-xl bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#DC2626] border border-[#FECACA] text-[11px] font-extrabold">✕ Annuler</button>
              </div>
            </div>
          `;
        }).join('');
      }
    }

    const pendingAwaitBuzzer = {};
    function getActiveUsedBuzzers() {
      const used = new Set();
      (Array.isArray(liveOrders) ? liveOrders : []).forEach((o) => {
        if (!o || o.status === 'cancelled' || o.status === 'completed' || o.kds_stage === 'completed') return;
        const b = String(o.bipper_number || '').trim().replace(/^#/, '');
        if (b) used.add(b.toUpperCase());
      });
      return used;
    }
    function pickNextFreeBuzzerLocal(maxPucks = 24) {
      const used = getActiveUsedBuzzers();
      for (let i = 1; i <= maxPucks; i += 1) {
        if (!used.has(String(i))) return String(i);
      }
      return '1';
    }
    let buzzerModalTargetOrderId = 0;
    function openBuzzerPickerModal(targetOrderId = 0) {
      buzzerModalTargetOrderId = Number(targetOrderId || 0);
      let modal = document.getElementById('pos-buzzer-picker-modal');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'pos-buzzer-picker-modal';
        modal.setAttribute('data-pos-backdrop', 'buzzer');
        modal.className = 'fixed inset-0 bg-[#111827]/60 backdrop-blur-xs hidden items-center justify-center p-4 z-[90]';
        document.body.appendChild(modal);
      }
      const used = getActiveUsedBuzzers();
      const nextFree = pickNextFreeBuzzerLocal(24);
      const cells = [];
      for (let i = 1; i <= 24; i += 1) {
        const busy = used.has(String(i));
        cells.push(`<button type="button" data-pos-act="pick-buzzer-num" data-val="${i}" class="py-2.5 rounded-xl font-mono text-sm font-black border transition cursor-pointer ${busy ? 'bg-[#F1F5F9] text-[#94A3B8] border-[#E2E8F0]' : 'bg-[#FEFCE8] hover:bg-[#F59E0B] hover:text-white text-[#92400E] border-[#FDE68A]'}">#${i}${busy ? '<span class="block text-[9px] font-bold">Occupé</span>' : ''}</button>`);
      }
      modal.innerHTML = `
        <div data-pos-stop class="bg-white border border-[#E2E8F0] rounded-2xl max-w-md w-full p-5 shadow-2xl space-y-4">
          <div class="flex items-center justify-between gap-2">
            <div>
              <h3 class="font-display text-lg font-black text-[#111827]">🔔 Attribuer un Bipeur Client</h3>
              <p class="text-xs text-[#64748B]">Les palets déjà remis aux commandes actives sont signalés.</p>
            </div>
            <button type="button" data-pos-act="close-buzzer-picker" class="w-8 h-8 rounded-xl bg-[#F1F5F9] font-black text-sm cursor-pointer">✕</button>
          </div>
          <div class="flex items-center gap-2">
            <button type="button" data-pos-act="pick-buzzer-num" data-val="${nextFree}" class="flex-1 py-2.5 px-3 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-xs font-black cursor-pointer">⚡ Attribuer prochain libre (#${nextFree})</button>
            <button type="button" data-pos-act="pick-buzzer-num" data-val="" class="py-2.5 px-3 rounded-xl bg-[#F1F5F9] text-[#475569] text-xs font-bold cursor-pointer">Aucun</button>
          </div>
          <div class="grid grid-cols-6 gap-1.5">${cells.join('')}</div>
        </div>
      `;
      modal.classList.replace('hidden', 'flex');
    }
    function closeBuzzerPickerModal() {
      const m = document.getElementById('pos-buzzer-picker-modal');
      if (m) m.classList.replace('flex', 'hidden');
    }
    function applyPickedBuzzerNumber(val) {
      const clean = String(val || '').trim();
      if (buzzerModalTargetOrderId > 0) {
        pendingAwaitBuzzer[buzzerModalTargetOrderId] = clean;
        const inp = document.getElementById(`await-bip-${buzzerModalTargetOrderId}`);
        if (inp) inp.value = clean;
      } else {
        const inp = document.getElementById('pos-bipper-input');
        if (inp) inp.value = clean ? `#${clean}` : '';
      }
      closeBuzzerPickerModal();
    }
    async function triggerPosBuzzerRing(orderId, btnEl) {
      const ord = liveOrders.find((o) => Number(o.id) === Number(orderId));
      const puck = ord?.bipper_number || '';
      if (window.PHMotion && btnEl) window.PHMotion.morphButtonState(btnEl, 'loading', 'Appel...');
      try {
        const res = await posFetch(`/api/orders/${orderId}/ring-buzzer`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ bipper_number: puck || undefined })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Échec appel bipeur');
        if (ord) ord.buzzer_rang_at = data.rang_at;
        fetch(POS_PRINT_BRIDGE_BASE + '/buzzer/ring', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Print-Bridge': '1' },
          body: JSON.stringify({ bipper_number: data.bipper_number })
        }).catch(() => {});
        if (window.PHMotion && btnEl) window.PHMotion.morphButtonState(btnEl, 'success', `Bipé #${data.bipper_number}`);
        showFeedback(`🔔 Bipeur #${data.bipper_number} appelé pour la commande #${orderId} !`, 'ok');
      } catch (e) {
        if (window.PHMotion && btnEl) window.PHMotion.morphButtonState(btnEl, 'error', '🔔 Biper');
        showFeedback(e.message || 'Erreur appel bipeur', 'error');
      }
    }

    let settlingLock = false;
    async function settleIncomingOrder(orderId, method, title, total, paymentSplits = []) {
      if (settlingLock) return;
      const bipEl = document.getElementById(`await-bip-${orderId}`);
      if (bipEl) pendingAwaitBuzzer[orderId] = bipEl.value.trim();
      const chosenBuzzer = String(pendingAwaitBuzzer[orderId] || '').trim();
      if (method === 'ticket_resto' && (!Array.isArray(paymentSplits) || paymentSplits.length === 0)) {
        openProPayModal({ mode: 'incoming_order', orderId, tab: 'pay', initialMethod: 'ticket_resto' });
        return;
      }
      settlingLock = true;
      showFeedback(`Encaissement commande #${orderId} en cours...`, 'ok');
      try {
        const res = await posFetch(`/api/orders/${orderId}/pay-and-send`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            payment_method: method,
            payment_method_title: title,
            total,
            bipper_number: chosenBuzzer || undefined,
            payments: Array.isArray(paymentSplits) ? paymentSplits : [],
            payment_splits: Array.isArray(paymentSplits) ? paymentSplits : [],
            staff_name: activeStaff?.name || 'Caisse POS'
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || ('Erreur encaissement HTTP ' + res.status));
        settlingOrderId = null;
        delete pendingAwaitBuzzer[orderId];
        const target = liveOrders.find(o => Number(o.id) === Number(orderId));
        if (target) {
          target.payment_status = 'paid';
          target.lifecycle_status = 'NEW';
          target.kds_stage = data.order?.kds_stage || 'prep';
          target.payment_method = method;
          target.payment_method_title = title;
          if (chosenBuzzer || data.order?.bipper_number) target.bipper_number = chosenBuzzer || data.order?.bipper_number;
        }
        renderLiveOrders();
        applyRealtimeHistoryEvent('paid', {
          id: Number(orderId),
          status: 'paid',
          payment_method: method,
          payment_method_title: title,
          total,
          payments: Array.isArray(paymentSplits) && paymentSplits.length ? paymentSplits : undefined
        });
        showFeedback(`✓ Commande #${orderId} encaissée (${title}) et envoyée en cuisine !`, 'ok');
      } catch (e) {
        showFeedback('Impossible d\'encaisser #' + orderId + ' : ' + e.message, 'error');
      } finally {
        settlingLock = false;
      }
    }

    function printIncomingOrder(orderId) {
      const o = liveOrders.find(x => Number(x.id) === Number(orderId));
      if (!o) return;
      const items = (o.line_items || []).map(li => ({
        qty: Number(li.quantity || 1),
        name: decodeEnt(li.name),
        price: Number(li.price || 0) || (Number(li.total || 0) / Math.max(1, Number(li.quantity || 1)))
      }));
      buildThermalReceipt(o.id, items, Number(o.total || 0));
      triggerPosPrint();
    }

    function handleIncomingNewOrderSocket(order) {
      if (!order || !order.id) return;
      liveOrders = liveOrders.filter(o => Number(o.id) !== Number(order.id));
      liveOrders.unshift(order);
      renderLiveOrders();
      applyRealtimeHistoryEvent('new', order);
      if (isOrderUnpaid(order) && window.PHMotion && typeof window.PHMotion.toast === 'function') {
        window.PHMotion.toast(`Nouvelle commande #${order.id} (${getOrderChannelLabel(order)}) À ENCAISSER`, {
          type: 'success',
          duration: 4500,
          actionLabel: 'Voir',
          onAction: () => switchPosMainView('orders')
        });
      }
    }

    socket.on('new_order', handleIncomingNewOrderSocket);
    socket.on('order:new', handleIncomingNewOrderSocket);

    function handleOrderUpdatedSocket(order) {
      if (!order) return;
      const oid = Number(order.id || order.order_id || order.order?.id || 0);
      if (oid > 0) {
        const idx = liveOrders.findIndex(o => Number(o.id) === oid);
        if (idx >= 0) liveOrders[idx] = { ...liveOrders[idx], ...(order.order || {}), ...order };
        renderLiveOrders();
      }
      applyRealtimeHistoryEvent('updated', order);
    }

    socket.on('order_updated', handleOrderUpdatedSocket);
    socket.on('order:updated', handleOrderUpdatedSocket);

    socket.on('order:paid', (payload) => {
      if (!payload) return;
      const oid = Number(payload.id || payload.order_id || payload.order?.id || 0);
      if (oid > 0) {
        const idx = liveOrders.findIndex(o => Number(o.id) === oid);
        if (idx >= 0) {
          liveOrders[idx] = {
            ...liveOrders[idx],
            ...(payload.order || {}),
            ...payload,
            payment_status: 'paid'
          };
          renderLiveOrders();
        }
      }
      applyRealtimeHistoryEvent('paid', payload);
    });

    socket.on('order:cancelled', (payload) => {
      if (!payload) return;
      const oid = Number(payload.id || payload.order_id || 0);
      if (oid > 0) {
        liveOrders = liveOrders.filter(o => Number(o.id) !== oid);
        renderLiveOrders();
      }
      applyRealtimeHistoryEvent('cancelled', payload);
    });

    socket.on('table_bills_updated', (list) => {
      if (Array.isArray(list)) {
        posTableBills = list;
        updateTableBillsUI();
        scheduleSilentHistoryRefresh();
      }
    });

    // =========================================================================
    // V9.0 POS PRO ENGINE : SESSION OPÉRATEUR, DÉLÉGATION D'ÉVÉNEMENTS, ÉDITION
    // COMMANDES (-> KDS MODIFIÉ), TIROIR/X/Z, Ruptures de stock, PAUSE WEB, PIN & FLAGS
    // =========================================================================
    let posSessionReady = false;
    let posTenantConfig = { modules: {} };
    let editingExistingOrderId = 0;
    let lastCashReportData = null;
    let posWebPaused = false;
    let posPinBuffer = '';

    let posPairingAttempted = false;
    function ensurePosPairModalDom() {
      if (document.getElementById('pos-device-pair-modal')) return;
      const div = document.createElement('div');
      div.id = 'pos-device-pair-modal';
      div.className = 'fixed inset-0 bg-[#1C1917]/85 hidden items-center justify-center p-4 z-[95]';
      div.innerHTML = `
        <div class="bg-[#FFFFFF] border border-[rgba(28,25,23,0.12)] rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
          <div>
            <h3 class="font-display text-xl font-semibold text-[#1C1917]">Appairage Caisse POS requis</h3>
            <p id="pos-pair-sub" class="text-xs text-[#57534E] mt-1 leading-relaxed">
              Cet établissement est protégé contre l'accès externe. Saisissez le code d'appairage à 6 chiffres généré dans <strong>WordPress / Applications &amp; Écrans</strong> (ou la clé de licence).
            </p>
          </div>
          <form id="pos-pair-form" class="space-y-3">
            <div>
              <label for="pos-pair-input" class="block text-xs font-medium text-[#44403C] mb-1">Code d'appairage (6 chiffres) ou clé établissement</label>
              <input id="pos-pair-input" type="password" required autocomplete="off" placeholder="Ex: 482913 ou PH-XXXX-XXXX" class="w-full px-3.5 py-2.5 rounded-xl border border-[rgba(28,25,23,0.16)] bg-white font-mono text-sm outline-none focus:border-[#1C1917]">
            </div>
            <div id="pos-pair-err" class="hidden rounded-xl p-2.5 text-xs font-medium bg-[#FEF2F2] text-[#991B1B] border border-[#FECACA]"></div>
            <button type="submit" id="pos-pair-submit" class="w-full py-3 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-medium cursor-pointer">
              Appairer cette caisse (30 jours)
            </button>
          </form>
        </div>
      `;
      document.body.appendChild(div);
      document.getElementById('pos-pair-form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const err = document.getElementById('pos-pair-err');
        const btn = document.getElementById('pos-pair-submit');
        const val = (document.getElementById('pos-pair-input')?.value || '').trim();
        err.classList.add('hidden');
        btn.disabled = true;
        btn.textContent = 'Vérification...';
        try {
          const isCode = /^\d{6}$/.test(val.replace(/\s+/g, ''));
          const payload = isCode
            ? { pairing_code: val.replace(/\s+/g, ''), role: 'pos', staff_name: 'Caisse POS' }
            : { license_key: val, role: 'pos', staff_name: 'Caisse POS' };
          const res = await fetch('/api/devices/pair', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify(payload)
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.authenticated) throw new Error(data.error || 'Code refusé.');
          posSessionReady = true;
          div.classList.replace('flex', 'hidden');
          if (typeof socket !== 'undefined' && socket) { socket.disconnect(); socket.connect(); }
          if (typeof loadLiveOrders === 'function') loadLiveOrders();
          if (typeof loadPosHistory === 'function') loadPosHistory(true);
          if (typeof loadPosTableBills === 'function') loadPosTableBills();
        } catch (ex) {
          err.textContent = ex.message || 'Échec appairage.';
          err.classList.remove('hidden');
        } finally {
          btn.disabled = false;
          btn.textContent = 'Appairer cette caisse (30 jours)';
        }
      });
    }

    function openPosPairModal(tenantName) {
      ensurePosPairModalDom();
      const el = document.getElementById('pos-device-pair-modal');
      if (el) {
        el.classList.replace('hidden', 'flex');
        const inp = document.getElementById('pos-pair-input');
        if (inp) setTimeout(() => inp.focus(), 60);
      }
    }

    async function ensurePosSession(force = false) {
      if (posSessionReady && !force) return true;
      try {
        if (!posPairingAttempted) {
          posPairingAttempted = true;
          const urlParams = new URLSearchParams(window.location.search);
          const pairTok = (urlParams.get('pair') || '').trim();
          if (pairTok) {
            const pRes = await fetch('/api/devices/pair', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              credentials: 'same-origin',
              body: JSON.stringify({ pair_token: pairTok, role: 'pos', staff_name: 'Caisse POS' })
            });
            urlParams.delete('pair');
            const cleanQs = urlParams.toString();
            window.history.replaceState({}, '', window.location.pathname + (cleanQs ? '?' + cleanQs : ''));
            if (pRes.ok) {
              posSessionReady = true;
              if (typeof socket !== 'undefined' && socket) { socket.disconnect(); socket.connect(); }
              return true;
            }
          }
        }
        const res = await fetch('/api/pos/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ staff_name: activeStaff?.name || 'Caisse POS' })
        });
        const data = await res.json().catch(() => ({}));
        if (data.authenticated) {
          posSessionReady = true;
          if (data.staff) {
            activeStaff = data.staff;
            const pill = document.getElementById('pos-staff-pill');
            if (pill) pill.textContent = data.staff.name || 'Caisse POS';
          }
          return true;
        }
        if (data.pairingRequired) {
          openPosPairModal(data.tenant_name || '');
          return false;
        }
        if (data.pinRequired) {
          openPinLockModal(true);
          return false;
        }
      } catch (e) {}
      return false;
    }

    async function posFetch(url, opts = {}) {
      await ensurePosSession();
      const merged = { credentials: 'same-origin', ...opts };
      let res = await fetch(url, merged);
      if (res.status === 401) {
        const ok = await ensurePosSession(true);
        if (ok) res = await fetch(url, merged);
      }
      return res;
    }

    function applyPosFeatureFlags(cfg) {
      if (!cfg || !cfg.modules) return;
      posTenantConfig = cfg;
      document.querySelectorAll('[data-pos-flag]').forEach(el => {
        const key = el.getAttribute('data-pos-flag');
        if (key && cfg.modules[key] === false) el.classList.add('hidden');
        else if (key && cfg.modules[key] === true) el.classList.remove('hidden');
      });
    }

    async function loadTenantPosConfig() {
      try {
        const res = await fetch('/api/tenant/config');
        if (res.ok) {
          const cfg = await res.json();
          applyPosFeatureFlags(cfg);
        }
      } catch (e) {}
    }

    // Délégation d'événements robuste (zéro listener perdu après innerHTML)
    document.addEventListener('click', (evt) => {
      const btn = evt.target && evt.target.closest ? evt.target.closest('[data-pos-action]') : null;
      if (!btn) return;
      const action = btn.getAttribute('data-pos-action');
      const oid = Number(btn.getAttribute('data-order-id') || 0);
      if (!oid) return;
      if (action === 'pay-open-picker') {
        settlingOrderId = oid;
        renderLiveOrders();
      } else if (action === 'pay-quick-cb') {
        const tot = Number(btn.getAttribute('data-total') || 0);
        settleIncomingOrder(oid, 'kiosk_nfc', 'Carte TPE (CB)', tot);
      } else if (action === 'pay-modal') {
        const meth = btn.getAttribute('data-method') || 'cod';
        openProPayModal({ mode: 'incoming_order', orderId: oid, tab: 'pay', initialMethod: meth });
      } else if (action === 'edit-order') {
        startEditExistingOrder(oid);
      } else if (action === 'cancel-order') {
        openCancelModal('incoming_order', String(oid));
      } else if (action === 'print-order') {
        printIncomingOrder(oid);
      } else if (action === 'auto-bip-await') {
        const nf = pickNextFreeBuzzerLocal(24);
        pendingAwaitBuzzer[oid] = nf;
        const inp = document.getElementById(`await-bip-${oid}`);
        if (inp) inp.value = nf;
      } else if (action === 'grid-bip-await') {
        openBuzzerPickerModal(oid);
      } else if (action === 'ring-buzzer') {
        triggerPosBuzzerRing(oid, btn);
      }
    });
    document.addEventListener('input', (evt) => {
      const inp = evt.target;
      if (inp && inp.dataset && inp.dataset.awaitBipOid) {
        pendingAwaitBuzzer[Number(inp.dataset.awaitBipOid)] = inp.value.trim();
      }
    });

    function playPosAlertBeep() {
      try {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        const ctx = new Ctx();
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 880;
        g.gain.setValueAtTime(0.18, ctx.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
        osc.connect(g); g.connect(ctx.destination);
        osc.start(); osc.stop(ctx.currentTime + 0.25);
      } catch (e) {}
    }

    // Mode Modification d'une commande existante (POS -> PATCH /api/orders/:id -> KDS MODIFIÉ)
    function startEditExistingOrder(orderId) {
      const ord = liveOrders.find(o => Number(o.id) === Number(orderId))
        || posHistoryOrders.find(o => Number(o.id) === Number(orderId));
      if (!ord) { showFeedback('Commande introuvable pour modification.', 'warn'); return; }
      editingExistingOrderId = Number(ord.id);
      const srcItems = Array.isArray(ord.line_items) ? ord.line_items : (Array.isArray(ord.items) ? ord.items : []);
      const normStr = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
      cart = srcItems.map(it => {
        const liveProd = catalog.find(p => Number(p.id) === Number(it.product_id) || normStr(p.name) === normStr(it.name));
        const qty = Math.max(1, parseInt(it.quantity, 10) || 1);
        const unitPrice = Number(it.price ?? (Number(it.total || 0) / qty)) || 0;
        return {
          productId: liveProd ? liveProd.id : Number(it.product_id || 0),
          name: decodeEnt(it.name || 'Article'),
          price: it.is_comped ? 0 : unitPrice,
          origPrice: unitPrice,
          basePrice: unitPrice,
          qty,
          skip_oven: liveProd ? isSkipOven(liveProd) : Boolean(it.skip_oven),
          size: it.size || '', crust: it.crust || '', base: it.base || '', cooking: it.cooking || '',
          menu_tier: it.menu_tier || '', menu_side: it.menu_side || '', menu_drink: it.menu_drink || '',
          extras: Array.isArray(it.extras) ? [...it.extras] : [],
          removals: Array.isArray(it.removals) ? [...it.removals] : [],
          note: it.note || '',
          comped: Boolean(it.is_comped),
          catColor: liveProd ? getProductCatMeta(liveProd).color : '#2563EB'
        };
      });
      const srvRaw = String(ord.service || ord.billing?.last_name || '').toLowerCase();
      if (srvRaw.includes('livraison')) setOrderType('Livraison');
      else if (srvRaw.includes('emporter')) setOrderType('À Emporter');
      else setOrderType('Sur Place');
      const custInp = document.getElementById('pos-customer');
      if (custInp) custInp.value = ord.customer_name || ord.billing?.first_name || '';
      const bipInp = document.getElementById('pos-bipper-input');
      if (bipInp) bipInp.value = ord.table_number || ord.bipper_number || '';
      const noteInp = document.getElementById('pos-order-note');
      if (noteInp) noteInp.value = ord.customer_note || '';

      const banner = document.getElementById('pos-edit-order-banner');
      const lbl = document.getElementById('pos-edit-order-label');
      const btn = document.getElementById('pos-submit-btn');
      if (banner && lbl) {
        lbl.textContent = `✏️ Modification Commande #${editingExistingOrderId} — Envoi rectificatif MODIFIÉ au KDS`;
        banner.classList.remove('hidden');
      }
      if (btn) btn.textContent = `💾 Enregistrer modifications #${editingExistingOrderId}`;
      switchPosMainView('register');
      renderCart();
      showFeedback(`Commande #${editingExistingOrderId} chargée pour modification.`, 'ok');
    }

    function cancelEditExistingOrder() {
      editingExistingOrderId = 0;
      const banner = document.getElementById('pos-edit-order-banner');
      if (banner) banner.classList.add('hidden');
      const btn = document.getElementById('pos-submit-btn');
      if (btn) btn.textContent = '⚡ Encaisser CB Direct';
      cart = [];
      renderCart();
    }

    async function saveEditedOrderToServer() {
      if (!editingExistingOrderId) return;
      if (!cart.length) { showFeedback('Ajoutez au moins un article (ou utilisez Annuler pour supprimer la commande).', 'warn'); return; }
      const btn = document.getElementById('pos-submit-btn');
      btn.disabled = true;
      btn.textContent = 'Enregistrement...';
      try {
        const oid = editingExistingOrderId;
        const bipperVal = (document.getElementById('pos-bipper-input')?.value || '').trim();
        const delFee = orderType === 'Livraison' ? Math.max(0, parseFloat(document.getElementById('pos-del-fee')?.value || '0') || 0) : 0;
        const res = await posFetch(`/api/orders/${oid}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            order_type: orderType,
            customer_name: document.getElementById('pos-customer')?.value.trim() || 'Client',
            customer_note: document.getElementById('pos-order-note')?.value.trim() || '',
            table_number: orderType === 'Sur Place' ? bipperVal : '',
            bipper_number: bipperVal,
            delivery_info: orderType === 'Livraison' ? {
              phone: document.getElementById('pos-del-phone')?.value.trim() || '',
              address: document.getElementById('pos-del-address')?.value.trim() || '',
              driver: document.getElementById('pos-del-driver')?.value.trim() || '',
              fee: delFee
            } : undefined,
            discount_amount: cartDiscountAmount(),
            staff_name: activeStaff?.name || 'Caisse POS',
            line_items: cart.map(i => ({
              product_id: i.productId,
              name: i.name,
              quantity: i.qty,
              price: i.price,
              orig_price: i.origPrice ?? i.price,
              is_comped: Boolean(i.comped),
              skip_oven: Boolean(i.skip_oven),
              size: i.size || '', crust: i.crust || '', base: i.base || '', cooking: i.cooking || '',
              menu_tier: i.menu_tier || '', menu_side: i.menu_side || '', menu_drink: i.menu_drink || '',
              extras: i.extras || [], removals: i.removals || [], note: i.note || ''
            }))
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || ('Erreur HTTP ' + res.status));
        cancelEditExistingOrder();
        loadLiveOrders();
        loadPosHistory(true);
        showFeedback(`✓ Commande #${oid} modifiée (v${data.revision || 2}) — Ticket rectificatif MODIFIÉ envoyé en cuisine !`, 'ok');
      } catch (e) {
        showFeedback('Impossible de modifier la commande : ' + e.message, 'error');
      } finally {
        btn.disabled = false;
        btn.textContent = editingExistingOrderId ? `💾 Enregistrer modifications #${editingExistingOrderId}` : '⚡ Encaisser CB Direct';
      }
    }

    // Onglet Caisse / Tiroir-Caisse / Rapports X & Z
    async function loadPosCashView() {
      const dateInp = document.getElementById('pos-cash-date');
      if (dateInp && !dateInp.value) dateInp.value = new Date().toISOString().slice(0, 10);
      const dateKey = dateInp?.value || new Date().toISOString().slice(0, 10);
      const tid = encodeURIComponent(window.PH_TENANT_ID || new URLSearchParams(window.location.search).get('tenant') || 'default');
      const csvLink = document.getElementById('pos-cash-csv-link');
      if (csvLink) csvLink.href = `/api/pos/reports/x?format=csv&date=${encodeURIComponent(dateKey)}&tenant=${tid}`;
      try {
        const res = await posFetch(`/api/pos/reports/x?date=${encodeURIComponent(dateKey)}`);
        const r = await res.json();
        if (!res.ok) throw new Error(r.error || 'Erreur chargement bilan en cours');
        lastCashReportData = r;
        renderPosCashView(r);
      } catch (e) {
        showFeedback('bilan de caisse indisponible : ' + e.message, 'error');
      }
    }

    function renderPosCashView(r) {
      const f = fmtPosEur;
      const kpis = document.getElementById('pos-cash-kpis');
      if (kpis) {
        kpis.innerHTML = `
          <div class="rounded-2xl bg-[#111827] text-[#FFFFFF] p-4"><div class="text-[10px] font-bold uppercase opacity-75">CA Total TTC</div><div class="font-display text-2xl font-black text-[#4ADE80] mt-1">${f(r.total_ttc)}</div><div class="text-[10px] opacity-75 mt-0.5">HT : ${f(r.total_ht)} • TVA : ${f(r.total_tva)}</div></div>
          <div class="rounded-2xl bg-[#FFFFFF] border border-[#E2E8F0] p-4"><div class="text-[10px] font-bold uppercase text-[#64748B]">Commandes encaissées</div><div class="font-display text-2xl font-black mt-1">${r.orders_count || 0}</div><div class="text-[10px] text-[#64748B] font-bold">Panier moy. : ${f(r.average_basket)}</div></div>
          <div class="rounded-2xl bg-[#FFFFFF] border border-[#E2E8F0] p-4"><div class="text-[10px] font-bold uppercase text-[#64748B]">Espèces théoriques</div><div class="font-display text-2xl font-black text-[#16A34A] mt-1">${f(r.cash_drawer?.expected_cash)}</div><div class="text-[10px] text-[#64748B] font-bold">Fond : ${f(r.cash_drawer?.opening_float)}</div></div>
          <div class="rounded-2xl bg-[#FFFFFF] border border-[#E2E8F0] p-4"><div class="text-[10px] font-bold uppercase text-[#64748B]">Remises &amp; Offerts</div><div class="font-display text-2xl font-black text-[#D97706] mt-1">${f((r.total_discounts || 0) + (r.total_comps || 0))}</div><div class="text-[10px] text-[#64748B] font-bold">Rem: ${f(r.total_discounts)} • Off: ${f(r.total_comps)}</div></div>
          <div class="rounded-2xl bg-[#FEF2F2] border border-[#FECACA] p-4"><div class="text-[10px] font-bold uppercase text-[#991B1B]">Annulations tracées</div><div class="font-display text-2xl font-black text-[#DC2626] mt-1">${r.cancellations_count || 0}</div><div class="text-[10px] text-[#991B1B] font-bold">Montant : ${f(r.cancellations_total)}</div></div>
        `;
      }
      const vatCard = document.getElementById('pos-cash-vat-card');
      if (vatCard) {
        const vb = r.vat_breakdown || {};
        vatCard.innerHTML = `
          <h3 class="font-display text-base font-black">🧾 Ventilation Multi-TVA (Restauration France)</h3>
          <table class="w-full text-xs">
            <thead><tr class="text-left text-[#64748B] border-b border-[#E2E8F0]"><th class="py-1.5">Taux TVA</th><th class="py-1.5 text-right">Base HT</th><th class="py-1.5 text-right">Montant TVA</th><th class="py-1.5 text-right">Total TTC</th></tr></thead>
            <tbody>
              ${['5.5', '10', '20'].map(k => {
                const row = vb[k] || { ht: 0, tva: 0, ttc: 0 };
                return `<tr class="border-b border-[#F1F5F9] font-bold"><td class="py-2">TVA ${k.replace('.', ',')}%</td><td class="py-2 text-right">${f(row.ht)}</td><td class="py-2 text-right">${f(row.tva)}</td><td class="py-2 text-right font-black">${f(row.ttc)}</td></tr>`;
              }).join('')}
              <tr class="font-black text-[#111827]"><td class="pt-2">TOTAL</td><td class="pt-2 text-right">${f(r.total_ht)}</td><td class="pt-2 text-right">${f(r.total_tva)}</td><td class="pt-2 text-right text-brand">${f(r.total_ttc)}</td></tr>
            </tbody>
          </table>
        `;
      }
      const payCard = document.getElementById('pos-cash-payments-card');
      if (payCard) {
        const b = r.breakdown || {};
        const tot = Math.max(0.01, Number(r.total_ttc || 0));
        payCard.innerHTML = `
          <h3 class="font-display text-base font-black">💳 Ventilation par Moyen de Paiement</h3>
          <div class="space-y-2">
            ${[
              ['💳 Carte Bancaire (CB / TPE)', b.cb || 0, '#2563EB'],
              ['📱 Sans contact', b.contactless || 0, '#0284C7'],
              ['💵 Espèces', b.cash || 0, '#16A34A'],
              ['🍽️ Tickets Restaurant / Swile', b.ticket_resto || 0, '#9333EA'],
              ['📄 Chèques', b.check || 0, '#0D9488'],
              ['🎁 Avoirs / Fidélité', b.voucher || 0, '#D97706']
            ].map(([lbl, val, col]) => {
              const p = r.total_ttc > 0 ? Math.min(100, Math.round((val / tot) * 100)) : 0;
              return `<div><div class="flex justify-between text-xs font-extrabold mb-1"><span>${lbl}</span><span>${f(val)} (${p}%)</span></div><div class="h-2 bg-[#E2E8F0] rounded-full overflow-hidden"><div style="width:${p}%;background:${col};" class="h-full rounded-full"></div></div></div>`;
            }).join('')}
          </div>
        `;
      }
      const cancCard = document.getElementById('pos-cash-cancellations-card');
      if (cancCard) {
        const list = r.cancellations || [];
        cancCard.innerHTML = `
          <h3 class="font-display text-base font-black">🛡️ Journal des Annulations (${list.length})</h3>
          ${!list.length ? '<div class="text-xs text-[#64748B] font-semibold">Aucune annulation enregistrée ce jour.</div>' : list.slice(0, 12).map(c => `
            <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs">
              <span><strong>#${c.order_id || '-'}</strong> • ${esc(c.reason)} <span class="text-[#64748B]">(${esc(c.staff_name || 'POS')}${c.refunded ? ' • Remboursé' : ''})</span></span>
              <strong class="text-[#DC2626] shrink-0">${f(c.amount)}</strong>
            </div>
          `).join('')}
        `;
      }
      const cd = r.cash_drawer || {};
      const ds = document.getElementById('pos-drawer-summary');
      if (ds) {
        ds.innerHTML = `
          <div class="bg-[#F8FAFC] rounded-xl p-2.5 border border-[#E2E8F0]"><div class="text-[10px] text-[#64748B] font-bold">Fond d'ouverture</div><div class="font-black text-sm">${f(cd.opening_float)}</div></div>
          <div class="bg-[#F8FAFC] rounded-xl p-2.5 border border-[#E2E8F0]"><div class="text-[10px] text-[#64748B] font-bold">Ventes espèces</div><div class="font-black text-sm text-[#16A34A]">+${f(cd.cash_sales)}</div></div>
          <div class="bg-[#F8FAFC] rounded-xl p-2.5 border border-[#E2E8F0]"><div class="text-[10px] text-[#64748B] font-bold">Entrées / Sorties</div><div class="font-black text-sm">+${f(cd.cash_in)} / -${f(cd.cash_out)}</div></div>
          <div class="bg-[#ECFDF5] rounded-xl p-2.5 border border-[#A7F3D0]"><div class="text-[10px] text-[#065F46] font-bold">Théorique tiroir</div><div class="font-black text-sm text-[#065F46]">${f(cd.expected_cash)}</div></div>
        `;
      }
      const dm = document.getElementById('pos-drawer-moves-list');
      if (dm) {
        const moves = cd.movements || [];
        dm.innerHTML = moves.length ? moves.slice(0, 15).map(m => `
          <div class="flex justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
            <span class="truncate"><strong>${esc(m.action)}</strong> • ${esc(m.reason || '-')}</span>
            <strong class="shrink-0">${m.amount ? f(m.amount) : '🔓'}</strong>
          </div>
        `).join('') : '<div class="text-[#64748B] font-semibold">Aucun mouvement tiroir aujourd\'hui.</div>';
      }
      const zList = document.getElementById('pos-z-closures-list');
      if (zList) {
        const cls = r.closures_today || [];
        zList.innerHTML = cls.length ? cls.map(z => `
          <div class="px-3 py-2 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] flex items-center justify-between gap-2">
            <span><strong>${esc(z.z_number)}</strong> • ${new Date(z.closed_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })} • Écart : <strong>${f(z.cash_variance)}</strong></span>
            <strong>${f(z.total_ttc)}</strong>
          </div>
        `).join('') : '';
      }
      updateCashVarianceDisplay();
    }

    async function submitCashDrawerMove(forcedAction) {
      const action = forcedAction || document.getElementById('pos-drawer-action')?.value || 'float_open';
      const amount = forcedAction === 'open_drawer' ? 0 : parseFloat(document.getElementById('pos-drawer-amount')?.value || '0');
      const reason = forcedAction === 'open_drawer' ? 'Ouverture tiroir manuelle' : (document.getElementById('pos-drawer-reason')?.value || '').trim();
      try {
        const res = await posFetch('/api/pos/cash-drawer', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, amount, reason, staff_name: activeStaff?.name || 'Caisse POS' })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Erreur mouvement tiroir');
        if (document.getElementById('pos-drawer-amount')) document.getElementById('pos-drawer-amount').value = '';
        if (document.getElementById('pos-drawer-reason')) document.getElementById('pos-drawer-reason').value = '';
        showFeedback(forcedAction === 'open_drawer' ? '🔓 Ouverture tiroir-caisse journalisée.' : '✓ Mouvement espèces enregistré.', 'ok');
        loadPosCashView();
      } catch (e) {
        showFeedback(e.message, 'error');
      }
    }

    function recalcCountedCash() {
      let sum = 0;
      document.querySelectorAll('#pos-cash-denom-grid input[data-denom]').forEach(inp => {
        const d = parseFloat(inp.getAttribute('data-denom') || '0');
        const q = Math.max(0, parseInt(inp.value || '0', 10) || 0);
        sum += d * q;
      });
      const out = document.getElementById('pos-z-counted-cash');
      if (out) out.value = (Math.round(sum * 100) / 100).toFixed(2);
      updateCashVarianceDisplay();
    }

    function updateCashVarianceDisplay() {
      const badge = document.getElementById('pos-z-variance-badge');
      if (!badge) return;
      const expected = Number(lastCashReportData?.cash_drawer?.expected_cash || 0);
      const raw = document.getElementById('pos-z-counted-cash')?.value;
      const counted = (raw !== '' && raw !== undefined && Number.isFinite(parseFloat(raw))) ? parseFloat(raw) : expected;
      const diff = Math.round((counted - expected) * 100) / 100;
      badge.textContent = `Écart : ${diff > 0 ? '+' : ''}${fmtPosEur(diff)}`;
      badge.className = Math.abs(diff) < 0.01
        ? 'px-3 py-2 rounded-xl bg-[#DCFCE7] text-[#15803D] text-xs font-black'
        : 'px-3 py-2 rounded-xl bg-[#FEF2F2] text-[#DC2626] text-xs font-black';
    }

    async function executeOfficialZClosure() {
      const counted = document.getElementById('pos-z-counted-cash')?.value;
      const dateKey = document.getElementById('pos-cash-date')?.value || new Date().toISOString().slice(0, 10);
      try {
        const res = await posFetch('/api/pos/reports/z', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ date: dateKey, counted_cash: counted, staff_name: activeStaff?.name || 'Manager' })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Erreur clôture de caisse');
        lastCashReportData = data.closure;
        showFeedback(`🔒 Clôture ${data.closure.z_number} validée ! CA TTC : ${fmtPosEur(data.closure.total_ttc)} • Écart : ${fmtPosEur(data.closure.cash_variance)}`, 'ok');
        loadPosCashView();
        printCurrentXZReport('Z', data.closure);
      } catch (e) {
        showFeedback('Erreur Clôture de caisse : ' + e.message, 'error');
      }
    }

    function printCurrentXZReport(kind, dataOverride) {
      const r = dataOverride || lastCashReportData;
      if (!r) { showFeedback('Chargez d\'abord le bilan de caisse.', 'warn'); return; }
      const f = fmtPosEur;
      const receipt = document.getElementById('pos-thermal-receipt');
      if (!receipt) return;
      const vb = r.vat_breakdown || {};
      const b = r.breakdown || {};
      receipt.innerHTML = `
        <div style="text-align:center;border-bottom:1px dashed #000;padding-bottom:6px;margin-bottom:6px;">
          <div style="font-size:15px;font-weight:900;">${esc(window.pizzaHubBranding?.brand_name || 'PIZZA HUB OS')}</div>
          <div style="font-size:14px;font-weight:900;margin-top:3px;">${kind === 'Z' ? ('CLÔTURE ' + esc(r.z_number || 'Z')) : 'TICKET X INTERMÉDIAIRE'}</div>
          <div style="font-size:10px;">Date : ${esc(r.date)} • ${new Date().toLocaleTimeString('fr-FR')}</div>
        </div>
        <div style="font-size:11px;line-height:1.5;">
          <div>Commandes : <strong>${r.orders_count || 0}</strong></div>
          <div>CA Total TTC : <strong>${f(r.total_ttc)}</strong></div>
          <div>Total HT : ${f(r.total_ht)} • TVA : ${f(r.total_tva)}</div>
          <div style="border-top:1px dashed #000;margin:5px 0;padding-top:4px;font-weight:900;">MULTI-TVA</div>
          ${['5.5', '10', '20'].map(k => `<div>TVA ${k}% : HT ${f(vb[k]?.ht)} | TVA ${f(vb[k]?.tva)} | TTC ${f(vb[k]?.ttc)}</div>`).join('')}
          <div style="border-top:1px dashed #000;margin:5px 0;padding-top:4px;font-weight:900;">MOYENS DE PAIEMENT</div>
          <div>CB/TPE : ${f(b.cb)} | Sans contact : ${f(b.contactless)}</div>
          <div>Espèces : ${f(b.cash)} | T.Resto : ${f(b.ticket_resto)}</div>
          <div>Chèques : ${f(b.check)} | Avoirs : ${f(b.voucher)}</div>
          <div style="border-top:1px dashed #000;margin:5px 0;padding-top:4px;">Remises : ${f(r.total_discounts)} • Offerts : ${f(r.total_comps)}</div>
          <div>Annulations : ${r.cancellations_count || 0} (${f(r.cancellations_total)})</div>
          <div>Tiroir théorique : ${f(r.cash_drawer?.expected_cash)}${kind === 'Z' ? ` | Compté : ${f(r.counted_cash)} | Écart : ${f(r.cash_variance)}` : ''}</div>
        </div>
      `;
      try { window.print(); } catch (e) {}
    }

    // Ruptures de stock rapide depuis le POS
    function openMode86Modal() {
      renderMode86List();
      document.getElementById('pos-Ruptures de stock-modal').classList.replace('hidden', 'flex');
    }
    function closeMode86Modal() {
      document.getElementById('pos-Ruptures de stock-modal').classList.replace('flex', 'hidden');
    }
    function renderMode86List() {
      const box = document.getElementById('pos-Ruptures de stock-list');
      if (!box) return;
      const q = (document.getElementById('pos-Ruptures de stock-search')?.value || '').trim().toLowerCase();
      const items = catalog.filter(p => !q || String(p.name || '').toLowerCase().includes(q));
      box.innerHTML = items.map(p => {
        const isOos = p.stock_status === 'outofstock';
        return `
          <button type="button" data-pos-act="toggle-86" data-pid="${p.id}" data-next="${isOos ? 'instock' : 'outofstock'}" class="p-3 rounded-xl border-2 text-left flex items-center justify-between gap-2 transition ${isOos ? 'bg-[#FEF2F2] border-[#DC2626]' : 'bg-[#FFFFFF] border-[#E2E8F0] hover:border-[#94A3B8]'}">
            <span class="text-xs font-extrabold truncate">${esc(decodeEnt(p.name))}</span>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-black shrink-0 ${isOos ? 'bg-[#DC2626] text-[#FFFFFF]' : 'bg-[#DCFCE7] text-[#15803D]'}">${isOos ? 'RUPTURE 86' : 'EN STOCK'}</span>
          </button>
        `;
      }).join('');
    }
    async function togglePosProduct86(prodId, nextStatus) {
      try {
        const res = await posFetch('/api/pos/catalog-86', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ product_id: prodId, stock_status: nextStatus })
        });
        if (!res.ok) throw new Error('Erreur Ruptures de stock');
        catalog = catalog.map(p => Number(p.id) === Number(prodId) ? { ...p, stock_status: nextStatus } : p);
        renderMode86List();
        renderProducts();
        showFeedback(nextStatus === 'outofstock' ? '🚫 Produit passé en RUPTURE (Ruptures de stock) sur tous les écrans.' : '✓ Produit remis EN STOCK sur tous les écrans.', nextStatus === 'outofstock' ? 'warn' : 'ok');
      } catch (e) { showFeedback(e.message, 'error'); }
    }

    // Pause commandes Web / Borne en 1 clic
    async function togglePosWebPause() {
      try {
        const nextPaused = !posWebPaused;
        const res = await posFetch('/api/service', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orders_paused: nextPaused })
        });
        if (!res.ok) throw new Error('Erreur bascule pause');
        posWebPaused = nextPaused;
        const btn = document.getElementById('pos-pause-web-btn');
        if (btn) {
          btn.textContent = posWebPaused ? '▶ Reprendre Web' : '⏸ Pause Web';
          btn.className = posWebPaused
            ? 'pos-subsurface bg-[#DC2626] text-[#FFFFFF] px-2.5 py-1.5 rounded-xl text-xs font-extrabold animate-pulse'
            : 'pos-subsurface bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A] px-2.5 py-1.5 rounded-xl text-xs font-extrabold';
        }
        showFeedback(posWebPaused ? '⏸ Commandes Web & Borne mises en PAUSE (la caisse POS reste active).' : '▶ Commandes Web & Borne réactivées.', posWebPaused ? 'warn' : 'ok');
      } catch (e) { showFeedback(e.message, 'error'); }
    }

    // Verrouillage Code PIN employé
    function openPinLockModal(mandatory = false) {
      posPinBuffer = '';
      updatePinDots();
      const closeBtn = document.getElementById('pos-pin-close-btn');
      if (closeBtn) closeBtn.classList.toggle('hidden', mandatory);
      document.getElementById('pos-pin-err')?.classList.add('hidden');
      document.getElementById('pos-pin-modal').classList.replace('hidden', 'flex');
    }
    function closePinLockModal() {
      document.getElementById('pos-pin-modal').classList.replace('flex', 'hidden');
    }
    function updatePinDots() {
      document.querySelectorAll('#pos-pin-dots span').forEach((s, i) => {
        s.className = i < posPinBuffer.length ? 'w-4 h-4 rounded-full bg-[#111827] border-2 border-[#111827]' : 'w-4 h-4 rounded-full border-2 border-[#CBD5E1]';
      });
    }
    function posPinClear() { posPinBuffer = ''; updatePinDots(); document.getElementById('pos-pin-err')?.classList.add('hidden'); }
    async function posPinKey(k) {
      if (posPinBuffer.length >= 4) return;
      posPinBuffer += k;
      updatePinDots();
      if (posPinBuffer.length === 4) {
        try {
          const res = await fetch('/api/staff/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify({ pin: posPinBuffer })
          });
          const data = await res.json().catch(() => ({}));
          if (res.ok && data.valid) {
            posSessionReady = true;
            activeStaff = data.staff || activeStaff;
            const pill = document.getElementById('pos-staff-pill');
            if (pill) pill.textContent = activeStaff.name;
            closePinLockModal();
            showFeedback(`✓ Connecté : ${activeStaff.name}`, 'ok');
          } else {
            document.getElementById('pos-pin-err')?.classList.remove('hidden');
            posPinBuffer = '';
            setTimeout(updatePinDots, 300);
          }
        } catch (e) { posPinBuffer = ''; updatePinDots(); }
      }
    }

    // Écoute temps réel des commandes Borne AWAITING_PAYMENT & modifications
    function handleAwaitingPaymentSocket(order) {
      if (!order || !order.id) return;
      liveOrders = liveOrders.filter(o => Number(o.id) !== Number(order.id));
      liveOrders.unshift({ ...order, lifecycle_status: 'AWAITING_PAYMENT', payment_status: 'unpaid' });
      renderLiveOrders();
      applyRealtimeHistoryEvent('new', order);
      playPosAlertBeep();
      showFeedback(`🔔 Nouvelle commande #${order.id} (${getOrderChannelLabel(order)}) À ENCAISSER AU COMPTOIR !`, 'warn');
    }
    socket.on('pos:awaiting_payment', handleAwaitingPaymentSocket);
    socket.on('order:awaiting_payment', handleAwaitingPaymentSocket);
    socket.on('order:modified', (payload) => {
      if (!payload) return;
      handleOrderUpdatedSocket(payload);
      loadPosHistory(true);
    });
    socket.on('config:updated', (cfg) => applyPosFeatureFlags(cfg));

    // Lien KDS avec ?tenant=
    (function () {
      const kdsLink = document.getElementById('pos-kds-link');
      const tid = window.PH_TENANT_ID || new URLSearchParams(window.location.search).get('tenant') || 'default';
      if (kdsLink) kdsLink.href = `/kitchen.kds2.html?tenant=${encodeURIComponent(tid)}`;
    })();

    updateHeldBadge();
    ensurePosSession().then(() => {
      loadTenantPosConfig();
      loadPosTableBills();
      loadLiveOrders();
      loadPosHistory();
      loadCatalog();
    });
    socket.on('orders:update', (payload) => {
      loadLiveOrders();
      if (payload && payload.type) {
        applyRealtimeHistoryEvent(payload.type === 'cancelled' ? 'cancelled' : (payload.type === 'paid' || payload.type === 'table_settled' ? 'paid' : 'updated'), payload);
      } else {
        loadPosHistory(true);
      }
    });
  

// === Délégation d'événements CSP stricte (0 attribut HTML on*=) ===
document.addEventListener('change', (e) => {
  const ch = e.target.closest('[data-pos-change]');
  if (!ch) return;
  const kind = ch.dataset.posChange;
  if (kind === 'load-cash') loadPosCashView();
  else if (kind === 'load-history') loadPosHistory();
  else if (kind === 'pp-toggle-split-item') ppToggleSplitItem(ch.dataset.uid || '', Number(ch.dataset.qty || 1));
});

document.addEventListener('input', (e) => {
  const inp = e.target.closest('[data-pos-input]');
  if (!inp) return;
  const kind = inp.dataset.posInput;
  if (kind === 'recalc-cash') recalcCountedCash();
  else if (kind === 'cash-variance') updateCashVarianceDisplay();
  else if (kind === 'render-history') renderPosHistoryList();
  else if (kind === 'render-cart') renderCart();
  else if (kind === 'variant-note') { if (posModalState) posModalState.freeNote = inp.value; }
  else if (kind === 'pp-tr-custom-face') ppSetTrPaperCustomFace(inp.value);
  else if (kind === 'pp-equal-parts') ppSelectEqualParts(inp.value);
  else if (kind === 'render-86') renderMode86List();
});

document.addEventListener('click', (e) => {
  const bd = e.target.closest('[data-pos-backdrop]');
  if (bd && e.target === bd) {
    const b = bd.dataset.posBackdrop;
    if (b === 'variant') closeVariantModal();
    else if (b === 'tables') closeTableBillsModal();
    else if (b === 'propay') closeProPayModal();
    else if (b === 'discount') closeDiscountModal();
    else if (b === 'cancel') closeCancelModal();
    else if (b === 'Ruptures de stock') closeMode86Modal();
    else if (b === 'held') closeHeldModal();
    else if (b === 'split') closeSplitModal();
    else if (b === 'zmodal') closeZModal();
    else if (b === 'buzzer') closeBuzzerPickerModal();
    return;
  }
  const stopBox = e.target.closest('[data-pos-stop]');
  const el = e.target.closest('[data-pos-act]');
  if (stopBox && (!el || !stopBox.contains(el))) return;
  if (!el) return;

  const act = el.dataset.posAct;
  const val = el.dataset.val || '';
  if (act === 'switch-view') switchPosMainView(val);
  else if (act === 'open-tables') openTableBillsModal();
  else if (act === 'close-tables') closeTableBillsModal();
  else if (act === 'open-held') openHeldModal();
  else if (act === 'close-held') closeHeldModal();
  else if (act === 'open-Ruptures de stock') openMode86Modal();
  else if (act === 'close-Ruptures de stock') closeMode86Modal();
  else if (act === 'toggle-web-pause') togglePosWebPause();
  else if (act === 'open-pin') openPinLockModal();
  else if (act === 'close-pin') closePinLockModal();
  else if (act === 'check-bridge') { if (window.checkPosPrinterBridge) window.checkPosPrinterBridge(true); }
  else if (act === 'refresh-all') { loadCatalog(); loadLiveOrders(); loadPosHistory(true); }
  else if (act === 'sync-offline') { if (window.PHPosOffline) window.PHPosOffline.syncPendingOfflineOrders(posFetch); }
  else if (act === 'load-cash') loadPosCashView();
  else if (act === 'print-xz') printCurrentXZReport(val);
  else if (act === 'verify-fiscal') verifyPosFiscalChain();
  else if (act === 'drawer-move') { if (val) submitCashDrawerMove(val); else submitCashDrawerMove(); }
  else if (act === 'exec-z') executeOfficialZClosure();
  else if (act === 'load-live') loadLiveOrders();
  else if (act === 'load-history') loadPosHistory();
  else if (act === 'history-filter') setPosHistoryFilter(val);
  else if (act === 'set-order-type') setOrderType(val);
  else if (act === 'cancel-edit') cancelEditExistingOrder();
  else if (act === 'trigger-print') triggerPosPrint();
  else if (act === 'hide-el') { const t = document.getElementById(el.dataset.target || ''); if (t) t.classList.add('hidden'); }
  else if (act === 'clear-table-target') clearActiveTableTarget();
  else if (act === 'apply-promo') posApplyPromo();
  else if (act === 'check-loyalty') posCheckLoyalty();
  else if (act === 'hold-order') holdCurrentOrder();
  else if (act === 'open-propay-cart') openProPayModal({ mode: 'cart', tab: el.dataset.tab || 'pay' });
  else if (act === 'open-discount-cart') openDiscountModal('cart');
  else if (act === 'open-cancel-cart') openCancelModal('cart');
  else if (act === 'clear-splits-close') { clearPaymentSplits(); closeSplitModal(); }
  else if (act === 'clear-splits') clearPaymentSplits();
  else if (act === 'primary-submit') handlePosPrimarySubmit();
  else if (act === 'close-variant') closeVariantModal();
  else if (act === 'confirm-variant') confirmVariantAdd();
  else if (act === 'print-proforma') printProPayProforma();
  else if (act === 'close-propay') closeProPayModal();
  else if (act === 'propay-tab') switchProPayTab(val);
  else if (act === 'propay-method') selectProPayMethod(el.dataset.method || '', el.dataset.label || '');
  else if (act === 'pp-tr-mode') ppSetTrMode(val);
  else if (act === 'pp-tr-quick-num') ppSetTrCardQuick(Number(val));
  else if (act === 'pp-tr-quick-str') ppSetTrCardQuick(val);
  else if (act === 'pp-clear') ppClearInput();
  else if (act === 'pp-tr-face') ppSetTrPaperFace(Number(val));
  else if (act === 'pp-tr-qty') ppChangeTrPaperQty(Number(val));
  else if (act === 'pp-send-tpe') ppSendToTpe();
  else if (act === 'pp-check-tpe') ppCheckTpeStatus();
  else if (act === 'pp-cancel-tpe') ppCancelTpe();
  else if (act === 'pp-exact') ppSetExact();
  else if (act === 'pp-bill') ppAddBill(Number(val));
  else if (act === 'pp-key') ppKey(val);
  else if (act === 'pp-backspace') ppBackspace();
  else if (act === 'pp-record') ppRecordPayment();
  else if (act === 'pp-split-mode') ppSetSplitMode(val);
  else if (act === 'pp-equal-parts') ppSelectEqualParts(Number(val));
  else if (act === 'pp-apply-equal') ppApplyEqualShareToPay();
  else if (act === 'pp-apply-items') ppApplySelectedItemsToPay();
  else if (act === 'pp-apply-custom') ppApplyCustomAmountToPay();
  else if (act === 'close-discount') closeDiscountModal();
  else if (act === 'quick-disc-pct') applyQuickDiscount('pct', Number(val));
  else if (act === 'custom-disc-pct') applyQuickDiscount('pct', parseFloat(document.getElementById('disc-custom-pct')?.value) || 0);
  else if (act === 'custom-disc-eur') applyQuickDiscount('eur', parseFloat(document.getElementById('disc-custom-eur')?.value) || 0);
  else if (act === 'clear-disc') applyQuickDiscount('', 0);
  else if (act === 'close-cancel') closeCancelModal();
  else if (act === 'confirm-cancel') confirmCancellationWithReason(val);
  else if (act === 'pin-key') posPinKey(val);
  else if (act === 'pin-clear') posPinClear();
  else if (act === 'close-split') closeSplitModal();
  else if (act === 'compute-split') computeEqualSplit(Number(val));
  else if (act === 'add-split-part') addPaymentSplitPart();
  else if (act === 'apply-splits-close') applyPaymentSplitsAndClose();
  else if (act === 'close-zmodal') closeZModal();
  else if (act === 'pick-cat') { activeCat = val; renderCategories(); renderProducts(); }
  else if (act === 'open-variant') openVariantModal(Number(el.dataset.pid));
  else if (act === 'quick-add') quickAdd(Number(el.dataset.pid), el);
  else if (act === 'single-opt') selectPosSingleOption(el.dataset.key || '', Number(el.dataset.idx));
  else if (act === 'multi-opt') togglePosMultiOption(el.dataset.key || '', Number(el.dataset.idx));
  else if (act === 'quick-knote') togglePosQuickKitchenNote(Number(el.dataset.idx));
  else if (act === 'resume-held') resumeHeldOrder(Number(el.dataset.idx));
  else if (act === 'delete-held') deleteHeldOrder(Number(el.dataset.idx));
  else if (act === 'remove-split') { paymentSplits.splice(Number(el.dataset.idx), 1); renderSplitPartsUI(); }
  else if (act === 'confirm-clear-cart') { cart = []; renderCart(); document.getElementById('pos-feedback')?.classList.add('hidden'); }
  else if (act === 'toggle-line-panel') toggleCartLinePanel(Number(el.dataset.idx));
  else if (act === 'edit-line-variant') openVariantModal(Number(el.dataset.pid), Number(el.dataset.idx));
  else if (act === 'change-qty') changeQty(Number(el.dataset.idx), Number(el.dataset.delta));
  else if (act === 'toggle-comp') toggleCartLineComp(Number(el.dataset.idx));
  else if (act === 'remove-line') removeCartLine(Number(el.dataset.idx));
  else if (act === 'toggle-loyalty') posToggleLoyaltyRedeem();
  else if (act === 'table-item-comp') toggleTableItemComp(el.dataset.bid || '', el.dataset.uid || '');
  else if (act === 'confirm-transfer') confirmTransferTable(el.dataset.bid || '');
  else if (act === 'hide-transfer-box') document.getElementById('transfer-box-' + (el.dataset.bid || ''))?.classList.add('hidden');
  else if (act === 'toggle-transfer-box') document.getElementById('transfer-box-' + (el.dataset.bid || ''))?.classList.toggle('hidden');
  else if (act === 'open-propay-table') openProPayModal({ mode: 'table', billId: el.dataset.bid || '', tab: el.dataset.tab || 'pay' });
  else if (act === 'add-to-table') startAddItemsToTable(el.dataset.bid || '');
  else if (act === 'open-discount-table') openDiscountModal('table', el.dataset.bid || '');
  else if (act === 'print-table-proforma') printTableProforma80mm(el.dataset.bid || '');
  else if (act === 'open-cancel-table') openCancelModal('table', el.dataset.bid || '');
  else if (act === 'pp-remove-pay') ppRemoveCartPayment(Number(el.dataset.idx));
  else if (act === 'select-history') selectPosHistoryOrder(Number(el.dataset.oid));
  else if (act === 'edit-order') startEditExistingOrder(Number(el.dataset.oid));
  else if (act === 'reprint-receipt') reprintHistoryOrderReceipt(Number(el.dataset.oid));
  else if (act === 'reprint-proforma') printHistoryProforma(Number(el.dataset.oid));
  else if (act === 'reprint-kitchen') reprintHistoryKitchenBon(Number(el.dataset.oid));
  else if (act === 'reorder-history') reorderFromHistory(Number(el.dataset.oid));
  else if (act === 'open-cancel-history') openCancelModal('history_order', String(el.dataset.oid || ''));
  else if (act === 'toggle-86') togglePosProduct86(Number(el.dataset.pid), el.dataset.next || 'outofstock');
  else if (act === 'open-buzzer-picker') openBuzzerPickerModal(0);
  else if (act === 'close-buzzer-picker') closeBuzzerPickerModal();
  else if (act === 'pick-buzzer-num') applyPickedBuzzerNumber(val);
  else if (act === 'open-voucher') openPosVoucherModal();
  else if (act === 'close-voucher') closePosVoucherModal();
  else if (act === 'voucher-preset') {
    const inp = document.getElementById('pos-voucher-amt');
    if (inp) inp.value = val;
  }
  else if (act === 'create-voucher') createPosVoucher();
  else if (act === 'copy-voucher') copyLastPosVoucher();
  else if (act === 'print-voucher') printLastPosVoucher();
});

let lastIssuedVoucher = null;

function openPosVoucherModal() {
  const m = document.getElementById('pos-voucher-modal');
  if (!m) return;
  document.getElementById('pos-voucher-err')?.classList.add('hidden');
  document.getElementById('pos-voucher-result')?.classList.add('hidden');
  m.classList.remove('hidden');
  m.classList.add('flex');
  loadPosVouchersList();
}

function closePosVoucherModal() {
  const m = document.getElementById('pos-voucher-modal');
  if (!m) return;
  m.classList.add('hidden');
  m.classList.remove('flex');
}

async function loadPosVouchersList() {
  const listEl = document.getElementById('pos-voucher-list');
  if (!listEl) return;
  try {
    const res = await fetch('/api/vouchers', { credentials: 'include' });
    const data = await res.json();
    const arr = Array.isArray(data.vouchers) ? data.vouchers : [];
    if (!arr.length) {
      listEl.innerHTML = '<div class="text-xs text-[#78716C]">Aucun avoir émis pour le moment.</div>';
      return;
    }
    listEl.innerHTML = arr.slice(0, 8).map((v) => {
      const used = Number(v.uses || 0) >= Number(v.max_uses || 1);
      return '<div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#F7F7F8] border border-[#ECECEF]">' +
        '<div><strong class="font-mono text-[#1C1917]">' + esc(v.code) + '</strong> <span class="text-[#065F46] font-bold">-' + Number(v.value || 0).toFixed(2).replace('.', ',') + ' €</span>' +
        '<div class="text-[11px] text-[#57534E]">' + esc(v.reason || '') + (v.order_id ? ' (#' + esc(v.order_id) + ')' : '') + ' — Exp. ' + esc(v.expires_at || '') + '</div></div>' +
        '<span class="px-2 py-0.5 rounded-md text-[10px] font-bold ' + (used ? 'bg-[#F1F5F9] text-[#64748B]' : 'bg-[#ECFDF5] text-[#065F46]') + '">' + (used ? 'Utilisé' : 'Actif') + '</span>' +
      '</div>';
    }).join('');
  } catch (_) {
    listEl.innerHTML = '<div class="text-xs text-[#991B1B]">Connectez la caisse pour consulter les avoirs.</div>';
  }
}

async function createPosVoucher() {
  const errEl = document.getElementById('pos-voucher-err');
  const resBox = document.getElementById('pos-voucher-result');
  const btn = document.getElementById('pos-voucher-create-btn');
  if (errEl) errEl.classList.add('hidden');
  const amount = parseFloat(document.getElementById('pos-voucher-amt')?.value || '0');
  const reason = (document.getElementById('pos-voucher-reason')?.value || '').trim();
  const orderId = (document.getElementById('pos-voucher-order')?.value || '').trim();
  if (!Number.isFinite(amount) || amount < 0.5) {
    if (errEl) { errEl.textContent = 'Indiquez un montant valide (min. 0,50 €).'; errEl.classList.remove('hidden'); }
    return;
  }
  if (btn) { btn.disabled = true; btn.textContent = 'Création...'; }
  try {
    const res = await fetch('/api/vouchers', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount_eur: amount, reason, order_id: orderId, valid_days: 30 })
    });
    const data = await res.json();
    if (!res.ok || !data.voucher) throw new Error(data.error || 'Création refusée');
    lastIssuedVoucher = data.voucher;
    const codeEl = document.getElementById('pos-voucher-code');
    const metaEl = document.getElementById('pos-voucher-meta');
    if (codeEl) codeEl.textContent = data.voucher.code;
    if (metaEl) metaEl.textContent = '-' + Number(data.voucher.value).toFixed(2).replace('.', ',') + ' € — Valable jusqu\'au ' + data.voucher.expires_at;
    if (resBox) resBox.classList.remove('hidden');
    loadPosVouchersList();
  } catch (e) {
    if (errEl) { errEl.textContent = e.message || 'Erreur réseau'; errEl.classList.remove('hidden'); }
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Générer le code avoir unique (valable 30 jours)'; }
  }
}

function copyLastPosVoucher() {
  if (!lastIssuedVoucher) return;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(lastIssuedVoucher.code).catch(() => {});
  }
  showFeedback('Code ' + lastIssuedVoucher.code + ' copié dans le presse-papiers.', 'ok');
}

function printLastPosVoucher() {
  if (!lastIssuedVoucher) return;
  const wl = window.pizzaHubBranding || { brand_name: 'Restaurant' };
  const el = document.getElementById('pos-thermal-receipt');
  if (!el) return;
  el.innerHTML =
    '<div style="text-align:center;border-bottom:1px dashed #000;padding-bottom:8px;margin-bottom:8px;">' +
    '<div style="font-size:16px;font-weight:900;">' + esc(wl.brand_name) + '</div>' +
    '<div style="font-size:13px;font-weight:800;margin-top:4px;">BON AVOIR CLIENT</div>' +
    '</div>' +
    '<div style="text-align:center;margin:12px 0;">' +
    '<div style="font-size:22px;font-weight:900;letter-spacing:2px;">' + esc(lastIssuedVoucher.code) + '</div>' +
    '<div style="font-size:18px;font-weight:800;margin-top:4px;">Valeur : ' + Number(lastIssuedVoucher.value).toFixed(2).replace('.', ',') + ' €</div>' +
    '<div style="font-size:11px;margin-top:6px;">Valable 1 fois jusqu\'au ' + esc(lastIssuedVoucher.expires_at) + '</div>' +
    '<div style="font-size:10px;margin-top:4px;">Utilisable sur le site, la borne ou au comptoir.</div>' +
    '</div>';
  try { window.print(); } catch (_) {}
}
