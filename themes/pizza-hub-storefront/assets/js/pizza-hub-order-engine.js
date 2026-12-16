/**
 * Pizza Hub OS — Moteur de Commande Unifié v4.0 (Façon McDo / Burger King / Domino's / Bistrot)
 * Partagé par tous les thèmes WordPress (`flagship-urban`, `trattoria-editorial`, `dark-atelier`, `express-app`)
 * et réutilisable par les apps Node.js.
 * - Zéro alert() / confirm() (validation inline rouge + shake + scroll auto)
 * - Wizard Seul vs En Menu (Normal +3,50€ / Maxi XL +5,00€) -> Étapes 1 à 4 avec glissement horizontal
 * - Personnalisation par type de plat (Pizzas, Burgers, Panuozzos/Wraps, Bistrot, Sides/Box, Sundae/Milkshake, Formules)
 * - Fly-to-Cart GPU 60fps, rebond élastique panier, bouton ✓ Ajouté, Toast non-bloquant
 * - Module Upsell Automatique dans le panier (« Complétez votre commande »)
 * - Réactivité Mode 86 en direct (« Victime de son succès »)
 */
(function () {
    'use strict';

    const CFG = window.PH_ENGINE_CONFIG || {};
    const AJAX_URL = CFG.ajaxUrl || '/wp-admin/admin-ajax.php';
    const TRACK_URL = CFG.trackUrl || '/suivi/';
    const FAQ_URL = CFG.faqUrl || '/faq-allergenes/';
    const STOCK_URL = CFG.stockUrl || '/wp-json/pizza-hub-sf/v1/stock';
    const NODE_URL = String(CFG.nodeUrl || '').replace(/\/+$/, '');
    const TENANT_ID = CFG.tenantId || 'default';
    const CART_KEY = CFG.cartKey || 'pizza_hub_sf_cart_v4';

    const PIZZA_SIZES = [
        { id: '31cm', label: 'M - 31cm', sub: 'Standard', extra: 0, iconPx: 20 },
        { id: '36cm', label: 'L - 36cm', sub: 'Grande', extra: 3.00, iconPx: 26 }
    ];
    const PIZZA_CRUSTS = [
        { id: 'napolitaine', label: 'Napolitaine 48h', extra: 0 },
        { id: 'fine', label: 'Fine Croustillante', extra: 0 },
        { id: 'cheesy', label: 'Bord Farci Fromage', extra: 2.50 }
    ];
    const PIZZA_BASES = [
        { id: 'tomate', label: 'Tomate', extra: 0 },
        { id: 'creme', label: 'Crème fraîche', extra: 0 }
    ];
    const PIZZA_REMOVALS = ['Sans oignons', 'Sans olives', 'Sans champignons', 'Sans roquette', 'Sans fromage'];
    const PIZZA_EXTRAS = [
        { name: 'Burrata', price: 3.50 },
        { name: 'Roquette', price: 1.00 },
        { name: 'Œuf', price: 1.20 },
        { name: 'Champignons', price: 1.00 },
        { name: 'Olives', price: 1.00 },
        { name: 'Gorgonzola', price: 1.80 }
    ];

    const BURGER_COOKINGS = ['À point', 'Bien cuit'];
    const BURGER_SAUCES = ['Ketchup', 'Mayo', 'Algérienne', 'Biggy', 'Samouraï'];
    const BURGER_REMOVALS = ['Sans oignons', 'Sans cornichons', 'Sans tomate', 'Sans salade', 'Sans sauce', 'Sans fromage'];
    const BURGER_EXTRAS = [
        { name: 'Double Steak', price: 2.50 },
        { name: 'Cheddar fondu', price: 1.00 },
        { name: 'Oignons caramélisés', price: 0.90 }
    ];

    const BISTROT_REMOVALS = ['Sans parmesan', 'Sans oignons', 'Sans croûtons', 'Sauce à part'];
    const BISTROT_EXTRAS = [
        { name: 'Extra Parmesan', price: 1.50 },
        { name: 'Extra Poulet Croustillant', price: 2.50 },
        { name: 'Burrata entière', price: 3.50 },
        { name: 'Huile Truffée', price: 1.50 }
    ];

    const SUNDAE_TOPPINGS = ['Caramel Beurre Salé', 'Chocolat Fondant', 'Coulis Fraise'];
    const MILKSHAKE_FLAVORS = ['Vanille Bourbon', 'Oreo Croustillant', 'Fraise', 'Chocolat', 'Kinder Bueno'];

    const MENU_TIERS = [
        { id: 'normal', label: 'Menu Normal', sub: 'Accompagnement + Boisson 33cl + 2 Sauces', extra: 3.50 },
        { id: 'maxi', label: 'Menu Maxi / XL', sub: 'Grand Accompagnement + Boisson + 2 Sauces', extra: 5.00 }
    ];

    const EXTRA_SAUCE_PRICE = 0.50;

    let catalog = Array.isArray(window.PH_STOREFRONT_CATALOG) ? window.PH_STOREFRONT_CATALOG : [];
    let cart = [];
    let cartServiceType = 'À Emporter';
    let toastTimer = null;
    let lastTriggerEl = null;

    // État Modules Enterprise v4.0 (Créneaux, Pause Rush, Promo, Fidélité, Stripe)
    let serviceState = {
        prep_time_minutes: Number(CFG.prepTimeMinutes || 20),
        orders_paused: Boolean(CFG.ordersPaused),
        pause_message: String(CFG.pauseMessage || 'Forte affluence en cuisine — reprise des commandes dans quelques minutes.'),
        slots: []
    };
    let selectedSlotMode = 'asap';
    let selectedSlot = '';
    let appliedPromo = null;
    let loyaltyMember = null;
    let loyaltyUseReward = false;
    let loyaltyLookupTimer = null;
    let paymentConfig = {
        enabled: Boolean(CFG.stripeEnabled),
        demo_mode: !CFG.stripeEnabled,
        publishable_key: String(CFG.stripePublishableKey || '')
    };
    let stripeInstance = null;
    let stripeElements = null;
    let stripeIntentId = '';
    let stripeMountedAmount = 0;

    function nodeApiUrl(path) {
        if (!NODE_URL) return '';
        const sep = path.includes('?') ? '&' : '?';
        return NODE_URL + path + sep + 'tenant=' + encodeURIComponent(TENANT_ID);
    }

    // État global du Wizard
    let wiz = null;

    /* ===================================================================
       UTILITAIRES
       =================================================================== */
    function esc(str) {
        return String(str || '').replace(/[&<>"']/g, function (m) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
        });
    }

    function safeImgUrl(u) {
        const s = String(u || '').trim();
        return (/^https?:\/\//i.test(s) || (s.startsWith('/') && !s.startsWith('//'))) ? s : '';
    }

    function fmtEur(n) {
        return Number(n || 0).toFixed(2).replace('.', ',') + ' €';
    }

    function norm(s) {
        return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    }

    function findProduct(id) {
        return catalog.find(function (p) { return Number(p.id) === Number(id); }) || null;
    }

    function getProductsByGroup(grp) {
        return catalog.filter(function (p) {
            if (p.stock_status === 'outofstock') return false;
            if (grp === 'sides-entrees' || grp === 'sides-tapas') {
                return p.filter_group === 'sides-entrees' || p.filter_group === 'sides-tapas';
            }
            return p.filter_group === grp;
        });
    }

    function getMenuSideOptions() {
        const sides = getProductsByGroup('sides-entrees');
        const out = [];
        const preferred = [
            { match: 'frites maison', extra: 0 },
            { match: 'frites cheddar', extra: 1.50 }
        ];
        preferred.forEach(function (spec) {
            const p = sides.find(function (x) { return norm(x.name).includes(spec.match); });
            if (p) out.push({ id: p.id, name: p.name, image: p.image, extra: spec.extra });
        });
        if (!out.length) {
            sides.slice(0, 4).forEach(function (p) {
                out.push({ id: p.id, name: p.name, image: p.image, extra: norm(p.name).includes('cheddar') ? 1.50 : 0 });
            });
        }
        return out;
    }

    function getMenuDrinks(largeOnly) {
        const all = getProductsByGroup('boissons');
        const filtered = largeOnly
            ? all.filter(function (d) { return d.is_large; })
            : all.filter(function (d) { return !d.is_large; });
        return filtered.length ? filtered : all;
    }

    function getSauceCatalog() {
        return [
            { id: 0, name: 'Ketchup', image: '', price: 0.60 },
            { id: 0, name: 'Mayo', image: '', price: 0.60 },
            { id: 0, name: 'Algérienne', image: '', price: 0.80 },
            { id: 0, name: 'Biggy', image: '', price: 0.80 },
            { id: 0, name: 'Samouraï', image: '', price: 0.80 },
            { id: 0, name: 'Barbecue', image: '', price: 0.80 }
        ];
    }

    /* ===================================================================
       ANIMATIONS GPU 60FPS : FLY-TO-CART, SPRING BOUNCE, CHECK BOUTON, TOAST
       =================================================================== */
    function prefersReducedMotion() {
        return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    function findCartTargetEl() {
        const selectors = [
            '#ph-cart-trigger-btn',
            '#ph-header-cart-count',
            '.ea-cart-dock-badge',
            '.ea-mobile-cart-bar.has-items .ea-mcart-badge',
            '.fu-cart-btn',
            '.te-cart-btn',
            '.da-cart-btn',
            '.ea-cart-btn'
        ];
        for (let i = 0; i < selectors.length; i++) {
            const el = document.querySelector(selectors[i]);
            if (el) {
                const r = el.getBoundingClientRect();
                if (r.width > 0 && r.height > 0) return el;
            }
        }
        return null;
    }

    function triggerCartBounce() {
        if (prefersReducedMotion()) return;
        const targets = document.querySelectorAll('#ph-header-cart-count, .js-ph-cart-count, .ea-cart-btn, .fu-cart-btn, .da-cart-btn, .te-cart-btn, .ea-cart-dock');
        targets.forEach(function (el) {
            el.classList.remove('ph-cart-bouncing');
            void el.offsetWidth;
            el.classList.add('ph-cart-bouncing');
        });
    }

    window.phTriggerFlyToCart = function (sourceEl, imageUrl) {
        if (prefersReducedMotion() || !imageUrl) {
            triggerCartBounce();
            return;
        }
        const targetEl = findCartTargetEl();
        if (!targetEl) {
            triggerCartBounce();
            return;
        }
        if (window.PHMotion && typeof window.PHMotion.flyToCart === 'function') {
            window.PHMotion.flyToCart(sourceEl, targetEl, imageUrl);
            setTimeout(triggerCartBounce, 500);
            return;
        }

        const startRect = (sourceEl && sourceEl.getBoundingClientRect && sourceEl.getBoundingClientRect().width > 0)
            ? sourceEl.getBoundingClientRect()
            : { left: window.innerWidth / 2 - 26, top: window.innerHeight / 2 - 26, width: 52, height: 52 };
        const endRect = targetEl.getBoundingClientRect();

        const startX = startRect.left + startRect.width / 2 - 26;
        const startY = startRect.top + startRect.height / 2 - 26;
        const endX = endRect.left + endRect.width / 2 - 26;
        const endY = endRect.top + endRect.height / 2 - 26;
        const midX = (startX + endX) / 2;
        const midY = Math.min(startY, endY) - 90;

        const dot = document.createElement('div');
        dot.className = 'ph-fly-dot';
        dot.style.left = startX + 'px';
        dot.style.top = startY + 'px';
        dot.innerHTML = '<img src="' + esc(imageUrl) + '" alt="" />';
        document.body.appendChild(dot);

        if (typeof dot.animate === 'function') {
            const anim = dot.animate([
                { transform: 'translate3d(0, 0, 0) scale(1)', opacity: 1 },
                { transform: 'translate3d(' + (midX - startX) + 'px, ' + (midY - startY) + 'px, 0) scale(0.82)', opacity: 0.96, offset: 0.48 },
                { transform: 'translate3d(' + (endX - startX) + 'px, ' + (endY - startY) + 'px, 0) scale(0.24)', opacity: 0.25 }
            ], {
                duration: 540,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                fill: 'forwards'
            });
            anim.onfinish = function () {
                dot.remove();
                triggerCartBounce();
            };
        } else {
            dot.remove();
            triggerCartBounce();
        }
    };

    function flashButtonAdded(btnEl) {
        if (!btnEl || btnEl.dataset.phFlashing === '1') return;
        const origHtml = btnEl.innerHTML;
        btnEl.dataset.phFlashing = '1';
        btnEl.classList.add('ph-btn-added-flash');
        btnEl.innerHTML = '✓ Ajouté';
        setTimeout(function () {
            btnEl.classList.remove('ph-btn-added-flash');
            btnEl.innerHTML = origHtml;
            delete btnEl.dataset.phFlashing;
        }, 620);
    }

    function showToast(msg, imgUrl, isErr) {
        if (window.PHMotion && typeof window.PHMotion.toast === 'function') {
            window.PHMotion.toast(msg, {
                image: imgUrl || '',
                type: isErr ? 'error' : 'success',
                duration: 3000,
                actionLabel: isErr ? '' : 'Voir le panier',
                onAction: isErr ? null : function () { window.phOpenCartDrawer(); }
            });
            return;
        }
        const el = document.getElementById('ph-toast');
        const txt = document.getElementById('ph-toast-msg');
        const img = document.getElementById('ph-toast-img');
        if (!el || !txt) return;
        el.style.background = isErr ? '#991B1B' : '#111827';
        txt.textContent = msg;
        if (img) {
            if (imgUrl) {
                img.src = imgUrl;
                img.style.display = 'block';
            } else {
                img.style.display = 'none';
            }
        }
        el.classList.add('is-visible');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () {
            el.classList.remove('is-visible');
        }, 3200);
    }

    /* ===================================================================
       GESTION DU PANIER & PERSISTANCE
       =================================================================== */
    function loadCart() {
        try {
            const raw = localStorage.getItem(CART_KEY);
            cart = raw ? JSON.parse(raw) : [];
            if (!Array.isArray(cart)) cart = [];
        } catch (e) {
            cart = [];
        }
    }

    function saveCart() {
        try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (e) {}
        updateCartBadge();
        renderPersistentCartSidebar();
    }

    function updateCartBadge() {
        const totalQty = cart.reduce(function (s, i) { return s + (Number(i.qty) || 1); }, 0);
        const badge = document.getElementById('ph-header-cart-count');
        if (badge) badge.textContent = String(totalQty);
        document.querySelectorAll('.js-ph-cart-count').forEach(function (el) { el.textContent = String(totalQty); });

        const summary = computeCartSummary();
        const totalVal = (summary && typeof summary.total === 'number') ? summary.total : (summary && summary.subtotal ? summary.subtotal : 0);
        const formattedTotal = totalVal.toFixed(2).replace('.', ',') + ' €';
        document.querySelectorAll('.js-ph-cart-total').forEach(function (el) { el.textContent = formattedTotal; });

        const mobileBars = document.querySelectorAll('.ss-mobile-cart-bar, .nt-mobile-cart-bar, .ms-mobile-cart-bar, .bp-mobile-cart-bar, .ti-mobile-cart-bar, .cv-mobile-cart-bar, .rd-mobile-cart-bar, .gk-mobile-cart-bar, .msu-mobile-cart-bar, .sg-mobile-cart-bar');
        mobileBars.forEach(function (bar) {
            bar.style.display = totalQty > 0 ? 'block' : 'none';
        });

        document.dispatchEvent(new CustomEvent('ph:cart:updated', { detail: { itemCount: totalQty, total: totalVal } }));
        document.dispatchEvent(new CustomEvent('ph_cart_updated', { detail: { itemCount: totalQty, total: totalVal } }));
    }

    function computeCartSummary() {
        const subtotal = cart.reduce(function (s, i) { return s + (Number(i.price || 0) * (Number(i.qty) || 1)); }, 0);
        const byBundle = {};
        cart.forEach(function (i) {
            if (!i.bundleId || !i.bundleTargetPrice) return;
            if (!byBundle[i.bundleId]) {
                byBundle[i.bundleId] = { name: i.bundleName, target: Number(i.bundleTargetPrice), baseSum: 0 };
            }
            byBundle[i.bundleId].baseSum += (Number(i.unitBasePrice || i.price) * (Number(i.qty) || 1));
        });
        let bundleDiscount = 0;
        const bundleLabels = [];
        Object.values(byBundle).forEach(function (b) {
            if (b.baseSum > b.target) {
                bundleDiscount += (b.baseSum - b.target);
                bundleLabels.push(b.name);
            }
        });
        bundleDiscount = Number(bundleDiscount.toFixed(2));
        const afterBundle = Math.max(0, Number((subtotal - bundleDiscount).toFixed(2)));

        let promoDiscount = 0;
        let promoLabel = '';
        let freeItemReward = '';
        if (appliedPromo && afterBundle > 0) {
            promoDiscount = Math.min(afterBundle, Number(appliedPromo.total_discount || 0));
            promoLabel = (appliedPromo.labels && appliedPromo.labels.length)
                ? appliedPromo.labels.join(' + ')
                : (appliedPromo.code ? ('Code ' + appliedPromo.code) : 'Remise Promo');
            freeItemReward = appliedPromo.free_item_reward || '';
        }
        promoDiscount = Number(promoDiscount.toFixed(2));

        let loyaltyDiscount = 0;
        let loyaltyLabel = '';
        if (loyaltyUseReward && loyaltyMember && loyaltyMember.can_redeem && afterBundle - promoDiscount > 0) {
            loyaltyDiscount = Math.min(afterBundle - promoDiscount, Number(loyaltyMember.reward_value_eur || 5));
            loyaltyLabel = loyaltyMember.reward_label || 'Récompense Fidélité';
        }
        loyaltyDiscount = Number(loyaltyDiscount.toFixed(2));

        const totalDiscount = Number((bundleDiscount + promoDiscount + loyaltyDiscount).toFixed(2));
        const breakdown = [];
        if (bundleDiscount > 0) breakdown.push({ label: 'Remise ' + bundleLabels.join(' + '), amount: bundleDiscount });
        if (promoDiscount > 0) breakdown.push({ label: promoLabel, amount: promoDiscount });
        if (loyaltyDiscount > 0) breakdown.push({ label: '' + loyaltyLabel, amount: loyaltyDiscount });

        return {
            subtotal: Number(subtotal.toFixed(2)),
            bundleDiscount: bundleDiscount,
            bundleLabel: bundleLabels.length ? ('Remise ' + bundleLabels.join(' + ')) : '',
            promoDiscount: promoDiscount,
            promoLabel: promoLabel,
            loyaltyDiscount: loyaltyDiscount,
            loyaltyLabel: loyaltyLabel,
            freeItemReward: freeItemReward,
            breakdown: breakdown,
            discount: totalDiscount,
            discountLabel: breakdown.map(function (b) { return b.label; }).join(' + '),
            total: Number(Math.max(0, subtotal - totalDiscount).toFixed(2))
        };
    }

    function formatExtrasArray(extrasMap) {
        const out = [];
        Object.keys(extrasMap || {}).forEach(function (name) {
            const entry = extrasMap[name];
            if (entry && entry.qty > 0) {
                out.push(entry.qty > 1 ? (name + ' (x' + entry.qty + ')') : name);
            }
        });
        return out;
    }

    /* ===================================================================
       RENDU PANIER PERMANENT (THEME EXPRESS-APP)
       =================================================================== */
    function renderPersistentCartSidebar() {
        const sideItemsEl = document.getElementById('ph-persistent-cart-items');
        const sideTotalEl = document.getElementById('ph-persistent-cart-total');
        const sideSubtotalEl = document.getElementById('ph-persistent-cart-subtotal');
        const sideDiscountRow = document.getElementById('ph-persistent-cart-discount-row');
        const sideDiscountLbl = document.getElementById('ph-persistent-cart-discount-label');
        const sideDiscountVal = document.getElementById('ph-persistent-cart-discount-val');
        const mobileBar = document.getElementById('ea-mobile-cart-bar');
        const mobileTotalEl = document.getElementById('ea-mobile-cart-total');

        const s = computeCartSummary();
        if (mobileTotalEl) {
            if (window.PHMotion && typeof window.PHMotion.animatePrice === 'function') window.PHMotion.animatePrice(mobileTotalEl, s.total, fmtEur);
            else mobileTotalEl.textContent = fmtEur(s.total);
        }
        if (mobileBar) mobileBar.classList.toggle('has-items', cart.length > 0);
        if (!sideItemsEl) return;

        if (!cart.length) {
            sideItemsEl.innerHTML = '<div style="text-align:center;padding:34px 12px;color:var(--ph-muted);font-size:13px;font-weight:600;">Votre panier est vide.<br><span style="font-size:12px;opacity:0.8;">Touchez un plat pour commander en quelques secondes.</span></div>';
            if (sideTotalEl) {
                if (window.PHMotion && typeof window.PHMotion.animatePrice === 'function') window.PHMotion.animatePrice(sideTotalEl, 0, fmtEur);
                else sideTotalEl.textContent = '0,00 €';
            }
            if (sideSubtotalEl) sideSubtotalEl.textContent = '0,00 €';
            if (sideDiscountRow) sideDiscountRow.style.display = 'none';
            return;
        }

        sideItemsEl.innerHTML = cart.map(function (i) {
            const metaLine = [i.size, i.crust, i.base, i.cooking, i.flavor, i.chantilly].filter(Boolean).join(' • ');
            return `
                <div class="ph-persistent-item ph-line-enter" style="padding:10px 0;border-bottom:1px solid var(--ph-border);display:flex;flex-direction:column;gap:5px;">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                        <div>
                            <div style="font-weight:800;font-size:13px;color:var(--ph-text);">
                                ${esc(i.name)}
                                ${i.menuTierLabel ? `<span class="ph-tag-pill ph-tag-amber" style="margin-left:4px;">${esc(i.menuTierLabel)}</span>` : ''}
                                ${i.bundleName ? `<span class="ph-tag-pill ph-tag-neutral" style="margin-left:4px;">${esc(i.bundleName)}</span>` : ''}
                            </div>
                            ${metaLine ? `<div style="font-size:11px;color:var(--ph-muted);">${esc(metaLine)}</div>` : ''}
                            ${i.menuSide ? `<div style="font-size:11px;color:var(--ph-muted);">↳ ${esc(i.menuSide)}${i.menuDrink ? ' • ' + esc(i.menuDrink) : ''}</div>` : ''}
                            ${(i.removals && i.removals.length) ? `<div class="ph-tag-list">${i.removals.map(function (r) { return `<span class="ph-tag-pill ph-tag-red">${esc(r)}</span>`; }).join('')}</div>` : ''}
                            ${(i.extras && i.extras.length) ? `<div class="ph-tag-list">${i.extras.map(function (ex) { return `<span class="ph-tag-pill ph-tag-green">+ ${esc(ex)}</span>`; }).join('')}</div>` : ''}
                        </div>
                        <strong style="font-size:13px;white-space:nowrap;">${fmtEur(i.price * i.qty)}</strong>
                    </div>
                    <div style="display:flex;justify-content:space-between;align-items:center;">
                        <div class="ph-qty-box">
                            <button type="button" class="ph-qty-btn" data-ph-qty-uid="${esc(i.uid)}" data-ph-qty-delta="-1">-</button>
                            <span style="font-size:12px;font-weight:800;min-width:16px;text-align:center;">${i.qty}</span>
                            <button type="button" class="ph-qty-btn" data-ph-qty-uid="${esc(i.uid)}" data-ph-qty-delta="1">+</button>
                        </div>
                        <button type="button" data-ph-remove-uid="${esc(i.uid)}" style="background:none;border:none;color:var(--brand-primary);font-size:11px;font-weight:700;cursor:pointer;">Retirer</button>
                    </div>
                </div>
            `;
        }).join('');

        if (sideSubtotalEl) sideSubtotalEl.textContent = fmtEur(s.subtotal);
        if (sideDiscountRow) {
            if (s.discount > 0) {
                sideDiscountRow.style.display = 'flex';
                if (sideDiscountLbl) sideDiscountLbl.textContent = s.discountLabel || 'Remise Formule';
                if (sideDiscountVal) sideDiscountVal.textContent = '-' + fmtEur(s.discount);
            } else {
                sideDiscountRow.style.display = 'none';
            }
        }
        if (sideTotalEl) {
            if (window.PHMotion && typeof window.PHMotion.animatePrice === 'function') window.PHMotion.animatePrice(sideTotalEl, s.total, fmtEur);
            else sideTotalEl.textContent = fmtEur(s.total);
        }
    }

    /* ===================================================================
       MODULE UPSELL AUTOMATIQUE (« COMPLÉTEZ VOTRE COMMANDE »)
       =================================================================== */
    function buildSmartUpsellSuggestions() {
        if (!cart.length) return [];

        const hasDrink = cart.some(function (i) {
            return i.filterGroup === 'boissons' || Boolean(i.menuDrink) || /cola|fanta|sprite|oasis|ice tea|eau|red bull|mangue/i.test(i.name);
        });
        const hasDessert = cart.some(function (i) {
            return i.filterGroup === 'desserts' || /tiramisu|cookie|fondant|nutella|sundae|milkshake/i.test(i.name);
        });
        const hasSauce = cart.some(function (i) {
            return i.filterGroup === 'sauces' || Boolean(i.includedSauce) || (i.includedSauces && i.includedSauces.length > 0);
        });
        const hasSide = cart.some(function (i) {
            return i.filterGroup === 'sides-entrees' || i.filterGroup === 'sides-tapas' || Boolean(i.menuSide);
        });

        const cartIds = new Set(cart.map(function (i) { return Number(i.productId); }));
        const picks = [];

        function pickFrom(group, preferredKeywords) {
            const pool = getProductsByGroup(group).filter(function (p) {
                return !cartIds.has(Number(p.id)) && !p.is_large;
            });
            for (let k = 0; k < preferredKeywords.length; k++) {
                const found = pool.find(function (p) { return norm(p.name).includes(preferredKeywords[k]); });
                if (found && !picks.some(function (x) { return x.id === found.id; })) return found;
            }
            return pool.find(function (p) { return !picks.some(function (x) { return x.id === p.id; }); }) || null;
        }

        if (!hasDrink) {
            const d = pickFrom('boissons', ['coca-cola 33', 'oasis tropical 33', 'ice tea']);
            if (d) picks.push({ prod: d, badge: 'Boisson fraîche' });
        }
        if (!hasDessert) {
            const ds = pickFrom('desserts', ['cookie', 'tiramisu kinder', 'fondant', 'tiramisu classique']);
            if (ds) picks.push({ prod: ds, badge: 'Touche sucrée' });
        }
        if (!hasSauce) {
            const sc = pickFrom('sauces', ['cheddar', 'biggy', 'algerienne', 'blanche']);
            if (sc) picks.push({ prod: sc, badge: 'Sauce maison' });
        }
        if (!hasSide && picks.length < 3) {
            const sd = pickFrom('sides-entrees', ['frites cheddar', 'mozzarella sticks', 'frites maison']);
            if (sd) picks.push({ prod: sd, badge: 'À partager' });
        }
        // Complète jusqu'à 3 suggestions pertinentes
        const extrasOrder = [
            ['desserts', ['tiramisu', 'cookie', 'fondant', 'mousse']],
            ['boissons', ['oasis tropical 33', 'ice tea', 'coca-cola zero']],
            ['sides-entrees', ['tenders', 'mozzarella sticks', 'onion rings']]
        ];
        extrasOrder.forEach(function (pair) {
            if (picks.length < 3) {
                const p = pickFrom(pair[0], pair[1]);
                if (p) picks.push({ prod: p, badge: 'Recommandé' });
            }
        });

        return picks.slice(0, 3);
    }

    window.phUpsellOneClickAdd = function (btnEl, productId) {
        const prod = findProduct(productId);
        if (!prod || prod.stock_status === 'outofstock') return;
        addDirectProductToCart(prod, btnEl);
        renderCartDrawer();
    };

    /* ===================================================================
       AJOUT DIRECT EN 1 CLIC (BOISSONS, SAUCES, DESSERTS INDIVIDUELS)
       =================================================================== */
    function addDirectProductToCart(prod, sourceEl) {
        const uid = 'direct_' + prod.id;
        const existing = cart.find(function (x) { return x.uid === uid && !x.bundleId; });
        if (existing) {
            existing.qty += 1;
        } else {
            cart.push({
                uid: uid,
                productId: prod.id,
                name: prod.name,
                filterGroup: prod.filter_group,
                image: prod.image,
                unitBasePrice: Number(prod.price || 0),
                price: Number(prod.price || 0),
                qty: 1,
                skip_oven: Boolean(prod.skip_oven),
                menuTierLabel: '',
                menuSide: '',
                menuDrink: '',
                size: '',
                crust: '',
                base: '',
                cooking: '',
                flavor: '',
                chantilly: '',
                includedSauce: '',
                includedSauces: [],
                removals: [],
                extras: [],
                note: ''
            });
        }
        saveCart();
        if (sourceEl) flashButtonAdded(sourceEl);
        window.phTriggerFlyToCart(sourceEl || lastTriggerEl, prod.image);
        showToast(prod.name + ' ajouté au panier', prod.image, false);
    }

    /* ===================================================================
       WIZARD DE CONFIGURATION UNIFIÉ (FAÇON MCDO / BURGER KING / BISTROT)
       =================================================================== */
    const wizBackdrop = document.getElementById('ph-config-drawer');
    const wizTitle = document.getElementById('ph-wiz-title');
    const wizSub = document.getElementById('ph-wiz-sub');
    const wizThumb = document.getElementById('ph-wiz-thumb');
    const wizProgWrap = document.getElementById('ph-wiz-progress-wrap');
    const wizStepsRow = document.getElementById('ph-wiz-steps-row');
    const wizFill = document.getElementById('ph-wiz-fill');
    const wizBody = document.getElementById('ph-wiz-body');
    const wizContent = document.getElementById('ph-wiz-content');
    const wizError = document.getElementById('ph-wiz-error');
    const wizPrevBtn = document.getElementById('ph-wiz-prev');
    const wizNextBtn = document.getElementById('ph-wiz-next');
    const wizNextLabel = document.getElementById('ph-wiz-next-label');
    const wizLivePrice = document.getElementById('ph-wiz-live-price');

    function closeWizard() {
        if (!wizBackdrop) return;
        wizBackdrop.classList.remove('open');
        if (typeof window._phSavedScrollY === 'number') {
            requestAnimationFrame(function () { window.scrollTo(0, window._phSavedScrollY); });
        }
        wizBackdrop.setAttribute('aria-hidden', 'true');
        wiz = null;
    }

    if (document.getElementById('ph-wiz-close')) {
        document.getElementById('ph-wiz-close').addEventListener('click', closeWizard);
    }
    if (wizBackdrop) {
        wizBackdrop.addEventListener('click', function (e) {
            if (e.target === wizBackdrop) closeWizard();
        });
    }

    function showWizError(msg, groupId) {
        if (wizError) {
            wizError.textContent = msg;
            wizError.style.display = 'block';
        }
        if (groupId) {
            const grp = document.getElementById(groupId);
            if (grp) {
                grp.classList.remove('ph-field-error');
                void grp.offsetWidth;
                grp.classList.add('ph-field-error');
                grp.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        } else if (wizBody) {
            wizBody.scrollTo({ top: 0, behavior: 'smooth' });
        }
    }

    function clearWizError() {
        if (wizError) wizError.style.display = 'none';
        if (wizContent) {
            wizContent.querySelectorAll('.ph-field-error').forEach(function (el) {
                el.classList.remove('ph-field-error');
            });
        }
    }

    function getWizardSteps() {
        if (!wiz) return [];
        if (wiz.kind === 'main') {
            if (wiz.dishType === 'pizza') {
                return [{ key: 'customize', label: 'Personnaliser la Pizza' }];
            }
            if (wiz.isMenu) {
                return [
                    { key: 'mode', label: '1. Format' },
                    { key: 'customize', label: '2. Le Burger' },
                    { key: 'side', label: '3. Accompagnement' },
                    { key: 'drink', label: '4. Boisson 33cl' }
                ];
            }
            return [
                { key: 'mode', label: '1. Format' },
                { key: 'customize', label: '2. Personnaliser' }
            ];
        }
        if (wiz.kind === 'formula') {
            const lblMain = wiz.formulaSpec.mainFilter === 'burger' ? 'Burger' : 'Pizza';
            const s = [{ key: 'f_mains', label: '1. ' + lblMain + (wiz.formulaSpec.mainCount > 1 ? 's (' + wiz.formulaSpec.mainCount + ')' : '') }];
            if (wiz.formulaSpec.sideCount > 0) s.push({ key: 'f_sides', label: '2. Accompagnement' });
            if (wiz.formulaSpec.drinkCount > 0) s.push({ key: 'f_drinks', label: 'Boissons (' + wiz.formulaSpec.drinkCount + ')' });
            if (wiz.formulaSpec.dessertCount > 0) s.push({ key: 'f_desserts', label: 'Dessert' });
            return s;
        }
        return [{ key: 'single', label: 'Options' }];
    }

    function computeWizardPrice() {
        if (!wiz) return 0;
        const base = Number(wiz.prod.price || 0);
        if (wiz.kind === 'main') {
            let total = base;
            if (wiz.isMenu) {
                const tier = MENU_TIERS.find(function (t) { return t.id === wiz.menuTier; }) || MENU_TIERS[0];
                total += tier.extra;
                if (wiz.menuSide && wiz.menuSide.extra) total += Number(wiz.menuSide.extra);
                Object.values(wiz.extraSauces || {}).forEach(function (entry) {
                    total += (entry.qty || 0) * EXTRA_SAUCE_PRICE;
                });
            }
            if (wiz.dishType === 'pizza') {
                const sz = PIZZA_SIZES.find(function (x) { return x.id === wiz.sizeId; });
                const cr = PIZZA_CRUSTS.find(function (x) { return x.id === wiz.crustId; });
                const bs = PIZZA_BASES.find(function (x) { return x.id === wiz.baseId; });
                if (sz) total += sz.extra;
                if (cr) total += cr.extra;
                if (bs) total += bs.extra;
            }
            Object.values(wiz.extras || {}).forEach(function (entry) {
                total += (entry.qty || 0) * Number(entry.price || 0);
            });
            return Number(total.toFixed(2));
        }
        if (wiz.kind === 'bistrot') {
            let total = base;
            Object.values(wiz.extras || {}).forEach(function (entry) {
                total += (entry.qty || 0) * Number(entry.price || 0);
            });
            return Number(total.toFixed(2));
        }
        if (wiz.kind === 'side') {
            let total = base;
            Object.values(wiz.extraSauces || {}).forEach(function (entry) {
                total += (entry.qty || 0) * EXTRA_SAUCE_PRICE;
            });
            return Number(total.toFixed(2));
        }
        if (wiz.kind === 'dessert_custom') {
            return base;
        }
        if (wiz.kind === 'formula') {
            return Number(wiz.formulaSpec.targetPrice || base);
        }
        return base;
    }

    function updateWizardHeaderAndFooter() {
        if (!wiz) return;
        const steps = getWizardSteps();
        const isLast = (wiz.stepIdx >= steps.length - 1);

        if (steps.length > 1) {
            wizProgWrap.style.display = 'block';
            wizStepsRow.innerHTML = steps.map(function (st, idx) {
                const cls = idx === wiz.stepIdx ? 'is-active' : (idx < wiz.stepIdx ? 'is-done' : '');
                return '<div class="ph-wiz-step-chip ' + cls + '">' + esc(st.label) + '</div>';
            }).join('');
            const pct = Math.round(((wiz.stepIdx + 1) / steps.length) * 100);
            wizFill.style.width = pct + '%';
        } else {
            wizProgWrap.style.display = 'none';
        }

        wizPrevBtn.style.display = wiz.stepIdx > 0 ? 'inline-flex' : 'none';
        if (isLast) {
            wizNextLabel.textContent = 'Ajouter au panier';
        } else {
            const nextStep = steps[wiz.stepIdx + 1];
            wizNextLabel.textContent = 'Suivant : ' + nextStep.label;
        }
        if (window.PHMotion && typeof window.PHMotion.animatePrice === 'function') {
            window.PHMotion.animatePrice(wizLivePrice, computeWizardPrice(), fmtEur);
        } else {
            wizLivePrice.textContent = fmtEur(computeWizardPrice());
        }
    }

    function renderWizardStep(direction) {
        if (!wiz || !wizContent) return;
        clearWizError();
        const steps = getWizardSteps();
        const cur = steps[wiz.stepIdx] || steps[0];
        let html = '';

        if (wiz.kind === 'main') {
            if (cur.key === 'mode') html = renderMainModeStep();
            else if (cur.key === 'customize') html = renderMainCustomizeStep();
            else if (cur.key === 'side') html = renderMenuSideStep();
            else if (cur.key === 'drink') html = renderMenuDrinkStep();
            else if (cur.key === 'sauces') html = renderMenuSaucesStep();
        } else if (wiz.kind === 'bistrot') {
            html = renderBistrotStep();
        } else if (wiz.kind === 'side') {
            html = renderSideSaucesStep();
        } else if (wiz.kind === 'dessert_custom') {
            html = renderDessertCustomStep();
        } else if (wiz.kind === 'formula') {
            html = renderFormulaStep(cur.key);
        }

        let allergensHtml = '';
        if (wiz.stepIdx === 0 && wiz.prod && Array.isArray(wiz.prod.allergen_labels) && wiz.prod.allergen_labels.length > 0) {
            allergensHtml = `
                <div class="ph-allergen-strip">
                    <span style="font-weight:800;">⚠️ Allergènes (UE) :</span>
                    ${wiz.prod.allergen_labels.map(function (lbl) {
                        return `<span class="ph-allergen-badge">${esc(lbl)}</span>`;
                    }).join('')}
                    <a href="${esc(FAQ_URL)}" target="_blank" rel="noopener" style="margin-left:auto;font-weight:800;color:var(--brand-primary);text-decoration:underline;font-size:11px;">Tableau légal</a>
                </div>
            `;
        }

        if (!document.getElementById('ph-wiz-smooth-css')) {
            const st = document.createElement('style');
            st.id = 'ph-wiz-smooth-css';
            st.textContent =
                '@keyframes phWizSoftNext{from{opacity:0.65;transform:translate3d(10px,0,0)}to{opacity:1;transform:translate3d(0,0,0)}}' +
                '@keyframes phWizSoftPrev{from{opacity:0.65;transform:translate3d(-10px,0,0)}to{opacity:1;transform:translate3d(0,0,0)}}' +
                '.ph-wiz-pane-next{animation:phWizSoftNext 200ms cubic-bezier(0.22,1,0.36,1) both!important;}' +
                '.ph-wiz-pane-prev{animation:phWizSoftPrev 200ms cubic-bezier(0.22,1,0.36,1) both!important;}' +
                '.ph-wiz-pane-static,.ph-wiz-pane-static *{animation:none!important;}' +
                '#ph-wizard-content button{transition:background-color 160ms ease,border-color 160ms ease,color 160ms ease,box-shadow 160ms ease,transform 140ms cubic-bezier(0.22,1,0.36,1)!important;}' +
                '#ph-wizard-content button:active{transform:scale(0.985);}';
            document.head.appendChild(st);
        }

        const isStepChange = (direction === 'next' || direction === 'prev');
        const prevScroll = wizBody ? wizBody.scrollTop : 0;
        const animCls = direction === 'prev' ? 'ph-wiz-pane-prev' : (direction === 'next' ? 'ph-wiz-pane-next' : 'ph-wiz-pane-static');
        const badgedHtml = html
            .replace(/\(obligatoire\)/gi, '<span style="display:inline-block;margin-left:6px;padding:2px 8px;border-radius:999px;font-size:10px;font-weight:800;text-transform:uppercase;background:#FEE2E2;color:#B91C1C;letter-spacing:0.03em;">Obligatoire</span>')
            .replace(/\(optionnel\)/gi, '<span style="display:inline-block;margin-left:6px;padding:2px 8px;border-radius:999px;font-size:10px;font-weight:700;text-transform:uppercase;background:#F1F5F9;color:#475569;letter-spacing:0.03em;">Optionnel</span>');
        wizContent.innerHTML = '<div class="' + animCls + '">' + allergensHtml + badgedHtml + '</div>';
        updateWizardHeaderAndFooter();
        if (wizBody) wizBody.scrollTop = isStepChange ? 0 : prevScroll;
    }

    /* --- ÉTAPE 0 : SEUL VS EN MENU (NORMAL +3,50€ / MAXI +5,00€) --- */
    function renderMainModeStep() {
        const baseP = Number(wiz.prod.price || 0);
        const tier = MENU_TIERS.find(function (t) { return t.id === wiz.menuTier; }) || MENU_TIERS[0];
        return `
            <div class="ph-opt-group">
                <div class="ph-opt-label"><span>Comment souhaitez-vous déguster ce plat ?</span></div>
                <div class="ph-mode-grid">
                    <button type="button" class="ph-mode-card ${wiz.isMenu ? 'selected' : ''}" onclick="window.phWizSetMenuMode(true)">
                        <span class="ph-mode-badge">★ Meilleur choix</span>
                        <span class="ph-mode-check">✓</span>
                        <div style="margin-top:26px;font-size:17px;font-weight:900;">En Menu Complet</div>
                        <div style="font-size:12.5px;color:var(--ph-muted);line-height:1.4;">+ 1 Accompagnement au choix<br>+ 1 Boisson fraîche<br>+ 2 Sauces maison incluses</div>
                        <div style="margin-top:8px;font-size:16px;font-weight:900;color:var(--brand-primary);">dès ${fmtEur(baseP + 3.50)}</div>
                    </button>

                    <button type="button" class="ph-mode-card ${!wiz.isMenu ? 'selected' : ''}" onclick="window.phWizSetMenuMode(false)">
                        <span class="ph-mode-check">✓</span>
                        <div style="margin-top:26px;font-size:17px;font-weight:900;">Plat Seul</div>
                        <div style="font-size:12.5px;color:var(--ph-muted);line-height:1.4;">Uniquement ${esc(wiz.prod.name)} avec toutes vos options de personnalisation.</div>
                        <div style="margin-top:8px;font-size:16px;font-weight:900;">${fmtEur(baseP)}</div>
                    </button>
                </div>

                ${wiz.isMenu ? `
                    <div class="ph-opt-label" style="margin-top:16px;"><span>Choisissez la taille de votre Menu</span></div>
                    <div class="ph-menu-tier-row">
                        ${MENU_TIERS.map(function (t) {
                            const sel = wiz.menuTier === t.id;
                            return `
                                <button type="button" class="ph-opt-btn ${sel ? 'selected' : ''}" style="flex-direction:column;align-items:flex-start;padding:13px;" onclick="window.phWizSetMenuTier('${t.id}')">
                                    <div style="width:100%;display:flex;justify-content:space-between;align-items:center;">
                                        <span style="font-weight:900;font-size:14px;">${esc(t.label)}</span>
                                        <span style="font-weight:900;">+${fmtEur(t.extra)}</span>
                                    </div>
                                    <span style="font-size:11.5px;color:var(--ph-muted);font-weight:600;margin-top:3px;">${esc(t.sub)}</span>
                                </button>
                            `;
                        }).join('')}
                    </div>
                ` : ''}
            </div>
        `;
    }

    /* --- ÉTAPE 1 : PERSONNALISATION DU PLAT PRINCIPAL --- */
    function renderMainCustomizeStep() {
        if (wiz.dishType === 'pizza') {
            return `
                <div class="ph-opt-group" id="ph-grp-size">
                    <div class="ph-opt-label"><span>1. Format Pizza (obligatoire)</span></div>
                    <div class="ph-opt-grid-3">
                        ${PIZZA_SIZES.map(function (sz) {
                            const sel = wiz.sizeId === sz.id;
                            return `
                                <button type="button" class="ph-opt-btn ${sel ? 'selected' : ''}" style="flex-direction:column;align-items:center;text-align:center;padding:12px 8px;" onclick="window.phWizSetProp('sizeId','${sz.id}')">
                                    <span style="width:${sz.iconPx}px;height:${sz.iconPx}px;border-radius:50%;border:2.5px solid currentColor;display:inline-flex;align-items:center;justify-content:center;font-size:9px;margin-bottom:4px;"></span>
                                    <strong style="font-size:13.5px;">${esc(sz.label)}</strong>
                                    <span style="font-size:11px;opacity:0.75;">${sz.extra > 0 ? '+' + fmtEur(sz.extra) : sz.sub}</span>
                                </button>
                            `;
                        }).join('')}
                    </div>
                </div>

                <div class="ph-opt-group" id="ph-grp-crust">
                    <div class="ph-opt-label"><span>2. Pâte Artisanale</span></div>
                    <div class="ph-opt-grid-3">
                        ${PIZZA_CRUSTS.map(function (cr) {
                            const sel = wiz.crustId === cr.id;
                            return `
                                <button type="button" class="ph-opt-btn ${sel ? 'selected' : ''}" style="flex-direction:column;align-items:flex-start;" onclick="window.phWizSetProp('crustId','${cr.id}')">
                                    <span>${esc(cr.label)}</span>
                                    <small style="opacity:0.75;">${cr.extra > 0 ? '+' + fmtEur(cr.extra) : 'Inclus'}</small>
                                </button>
                            `;
                        }).join('')}
                    </div>
                </div>

                <div class="ph-opt-group" id="ph-grp-base">
                    <div class="ph-opt-label"><span>3. Sauce de base</span></div>
                    <div class="ph-opt-grid">
                        ${PIZZA_BASES.map(function (bs) {
                            const sel = wiz.baseId === bs.id;
                            return `
                                <button type="button" class="ph-opt-btn ${sel ? 'selected' : ''}" onclick="window.phWizSetProp('baseId','${bs.id}')">
                                    <span>${esc(bs.label)}</span>
                                    <small>${bs.extra > 0 ? '+' + fmtEur(bs.extra) : 'Inclus'}</small>
                                </button>
                            `;
                        }).join('')}
                    </div>
                </div>

                ${renderRemovalsBlock(PIZZA_REMOVALS, '4. Retraits gratuits « SANS... »')}
                ${renderExtrasCounterBlock(PIZZA_EXTRAS, '5. Suppléments gourmands')}
                ${renderNoteBlock(['Bien cuite', 'Non coupée', 'Peu cuite'], '6. Note cuisine (optionnel)')}
            `;
        }

        // BURGER SMASH : Format, Cuisson, Sauces (Optionnel, max 2), Suppléments Burger
        const hasBeef = Boolean(wiz.prod.has_beef);
        const pickedBurgerSauces = Array.isArray(wiz.burgerSauces) ? wiz.burgerSauces : [];
        return `
            ${hasBeef ? `
                <div class="ph-opt-group" id="ph-grp-cooking">
                    <div class="ph-opt-label"><span>1. Cuisson du steak pur bœuf (obligatoire)</span></div>
                    <div class="ph-opt-grid">
                        ${BURGER_COOKINGS.map(function (ck) {
                            const sel = wiz.cooking === ck;
                            return `<button type="button" class="ph-opt-btn ${sel ? 'selected' : ''}" onclick="window.phWizSetProp('cooking','${esc(ck)}')"><span>${esc(ck)}</span>${sel ? '<span>✓</span>' : ''}</button>`;
                        }).join('')}
                    </div>
                </div>
            ` : ''}

            <div class="ph-opt-group" id="ph-grp-sauce">
                <div class="ph-opt-label"><span>Sauces Burger (optionnel) — max 2 (${pickedBurgerSauces.length}/2)</span></div>
                <div class="ph-opt-grid">
                    ${BURGER_SAUCES.map(function (sc) {
                        const sel = pickedBurgerSauces.indexOf(sc) >= 0;
                        return `<button type="button" class="ph-opt-btn ${sel ? 'selected' : ''}" onclick="window.phWizToggleBurgerSauce('${esc(sc)}')"><span>${esc(sc)}</span>${sel ? '<span>✓</span>' : ''}</button>`;
                    }).join('')}
                </div>
            </div>

            ${renderRemovalsBlock(BURGER_REMOVALS, 'Ingrédients à retirer (gratuit)')}
            ${renderExtrasCounterBlock(BURGER_EXTRAS, 'Suppléments Burger (optionnel)')}
            ${renderNoteBlock(['Bien chaud', 'Sauce à part', 'Sans sel'], 'Note cuisine (optionnel)')}
        `;
    }

    function renderRemovalsBlock(list, title) {
        return `
            <div class="ph-opt-group">
                <div class="ph-opt-label"><span>${esc(title)}</span></div>
                <div style="display:flex;flex-wrap:wrap;gap:7px;">
                    ${list.map(function (rem) {
                        const active = wiz.removals.indexOf(rem) >= 0;
                        return `<button type="button" class="ph-opt-btn is-removal ${active ? 'selected' : ''}" style="padding:7px 12px;border-radius:999px;font-size:12px;" onclick="window.phWizToggleRemoval('${esc(rem)}')">${active ? '✕ ' : ''}${esc(rem)}</button>`;
                    }).join('')}
                </div>
            </div>
        `;
    }

    function renderExtrasCounterBlock(list, title) {
        return `
            <div class="ph-opt-group">
                <div class="ph-opt-label"><span>${esc(title)}</span><span>Ajustez quantité (- 0 +)</span></div>
                <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:8px;">
                    ${list.map(function (ex) {
                        const qty = (wiz.extras[ex.name] && wiz.extras[ex.name].qty) || 0;
                        return `
                            <div class="ph-extra-stepper-row ${qty > 0 ? 'has-qty' : ''}">
                                <div style="min-width:0;">
                                    <div style="font-size:12.5px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(ex.name)}</div>
                                    <div style="font-size:11px;color:var(--ph-muted);font-weight:700;">+${fmtEur(ex.price)}</div>
                                </div>
                                <div class="ph-stepper-ctrl">
                                    <button type="button" class="ph-stepper-btn" onclick="window.phWizAdjExtra('${esc(ex.name)}', ${ex.price}, -1)" aria-label="Retirer">-</button>
                                    <span class="ph-stepper-val">${qty}</span>
                                    <button type="button" class="ph-stepper-btn" onclick="window.phWizAdjExtra('${esc(ex.name)}', ${ex.price}, 1)" aria-label="Ajouter">+</button>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
    }

    function renderNoteBlock(chips, title) {
        return `
            <div class="ph-opt-group">
                <div class="ph-opt-label"><span>${esc(title)}</span></div>
                <div class="ph-note-chips">
                    ${chips.map(function (c) {
                        return `<button type="button" class="ph-note-chip" onclick="window.phWizAppendNote('${esc(c)}')">+ ${esc(c)}</button>`;
                    }).join('')}
                </div>
                <input type="text" id="ph-wiz-note-input" value="${esc(wiz.note || '')}" oninput="window.phWizSetNote(this.value)" placeholder="Ex : Bien cuite, sauce à part..." style="width:100%;padding:10px 12px;border-radius:11px;border:1.5px solid var(--ph-border);background:var(--ph-surface-alt);color:var(--ph-text);font-size:13px;" />
            </div>
        `;
    }

    /* --- ÉTAPE 2 MENU : ACCOMPAGNEMENT --- */
    function renderMenuSideStep() {
        const sides = getMenuSideOptions();
        return `
            <div class="ph-opt-group" id="ph-grp-menu-side">
                <div class="ph-opt-label"><span>Choisissez votre accompagnement (obligatoire)</span></div>
                <div class="ph-visual-grid">
                    ${sides.map(function (s) {
                        const sel = wiz.menuSide && wiz.menuSide.name === s.name;
                        return `
                            <button type="button" class="ph-visual-card ${sel ? 'selected' : ''}" data-ph-side-id="${Number(s.id) || 0}" data-ph-side-name="${esc(s.name)}" data-ph-side-extra="${Number(s.extra) || 0}">
                                <span class="ph-visual-check">✓</span>
                                <img src="${esc(safeImgUrl(s.image))}" alt="${esc(s.name)}" loading="lazy" />
                                <div style="min-width:0;">
                                    <div style="font-size:13px;font-weight:800;line-height:1.25;">${esc(s.name)}</div>
                                    <div style="font-size:11.5px;font-weight:800;color:${s.extra > 0 ? 'var(--brand-primary)' : '#16A34A'};margin-top:3px;">${s.extra > 0 ? '+' + fmtEur(s.extra) : 'Inclus'}</div>
                                </div>
                            </button>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
    }

    /* --- ÉTAPE 3 MENU : BOISSON --- */
    function renderMenuDrinkStep() {
        const drinks = getMenuDrinks(false);
        return `
            <div class="ph-opt-group" id="ph-grp-menu-drink">
                <div class="ph-opt-label"><span>Choisissez votre boisson fraîche (obligatoire)</span></div>
                <div class="ph-visual-grid">
                    ${drinks.map(function (d) {
                        const sel = wiz.menuDrink && Number(wiz.menuDrink.id) === Number(d.id);
                        return `
                            <button type="button" class="ph-visual-card ${sel ? 'selected' : ''}" onclick="window.phWizPickMenuDrink(${Number(d.id) || 0})">
                                <span class="ph-visual-check">✓</span>
                                <img src="${esc(safeImgUrl(d.image))}" alt="${esc(d.name)}" loading="lazy" />
                                <div style="min-width:0;">
                                    <div style="font-size:13px;font-weight:800;line-height:1.25;">${esc(d.name)}</div>
                                    <div style="font-size:11px;font-weight:700;color:#16A34A;margin-top:2px;">Inclus</div>
                                </div>
                            </button>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
    }

    /* --- ÉTAPE 4 MENU & SIDES : SAUCES INCLUSES + SAUCES EXTRAS (+0,50€) --- */
    function renderMenuSaucesStep() {
        return renderSaucesSelectorBlock(2, 'Sauces incluses dans votre Menu');
    }

    function renderSideSaucesStep() {
        const maxInc = Number(wiz.prod.sauces_included || 1);
        return renderSaucesSelectorBlock(maxInc, maxInc > 1 ? ('Choisissez vos ' + maxInc + ' sauces incluses') : 'Choisissez votre sauce incluse offerte');
    }

    function renderSaucesSelectorBlock(maxIncluded, title) {
        const sauces = getSauceCatalog();
        const picked = wiz.includedSauces || [];
        return `
            <div class="ph-opt-group" id="ph-grp-inc-sauces">
                <div class="ph-opt-label">
                    <span>${esc(title)}</span>
                    <span style="background:var(--brand-primary);color:#FFF;padding:2px 9px;border-radius:999px;font-size:11px;">${picked.length} / ${maxIncluded}</span>
                </div>
                <div class="ph-visual-grid">
                    ${sauces.map(function (sc) {
                        const count = picked.filter(function (x) { return x === sc.name; }).length;
                        return `
                            <button type="button" class="ph-visual-card ${count > 0 ? 'selected' : ''}" onclick="window.phWizToggleIncludedSauce('${esc(sc.name)}', ${maxIncluded})">
                                <span class="ph-visual-check">${count > 1 ? 'x' + count : '✓'}</span>
                                ${sc.image ? `<img src="${esc(sc.image)}" alt="${esc(sc.name)}" loading="lazy" />` : ''}
                                <div style="min-width:0;">
                                    <div style="font-size:13px;font-weight:800;line-height:1.25;">${esc(sc.name)}</div>
                                    <div style="font-size:11px;color:#16A34A;font-weight:700;">Incluse</div>
                                </div>
                            </button>
                        `;
                    }).join('')}
                </div>
            </div>

            <div class="ph-opt-group">
                <div class="ph-opt-label"><span>Sauces supplémentaires (optionnel)</span><span>+${fmtEur(EXTRA_SAUCE_PRICE)} / pot</span></div>
                <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px;">
                    ${sauces.map(function (sc) {
                        const qty = (wiz.extraSauces[sc.name] && wiz.extraSauces[sc.name].qty) || 0;
                        return `
                            <div class="ph-extra-stepper-row ${qty > 0 ? 'has-qty' : ''}">
                                <div style="min-width:0;">
                                    <div style="font-size:12.5px;font-weight:800;">${esc(sc.name)}</div>
                                    <div style="font-size:11px;color:var(--ph-muted);">+${fmtEur(EXTRA_SAUCE_PRICE)}</div>
                                </div>
                                <div class="ph-stepper-ctrl">
                                    <button type="button" class="ph-stepper-btn" onclick="window.phWizAdjExtraSauce('${esc(sc.name)}', -1)">-</button>
                                    <span class="ph-stepper-val">${qty}</span>
                                    <button type="button" class="ph-stepper-btn" onclick="window.phWizAdjExtraSauce('${esc(sc.name)}', 1)">+</button>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
    }

    /* --- DESSERTS PERSONNALISABLES (SUNDAE / MILKSHAKE) --- */
    function renderDessertCustomStep() {
        const isSundae = norm(wiz.prod.name).includes('sundae');
        const list = isSundae ? SUNDAE_TOPPINGS : MILKSHAKE_FLAVORS;
        const lbl = isSundae ? '1. Choisissez votre nappage (obligatoire)' : '1. Choisissez votre parfum (obligatoire)';
        return `
            <div class="ph-opt-group" id="ph-grp-flavor">
                <div class="ph-opt-label"><span>${lbl}</span></div>
                <div class="ph-opt-grid">
                    ${list.map(function (fl) {
                        const sel = wiz.flavor === fl;
                        return `<button type="button" class="ph-opt-btn ${sel ? 'selected' : ''}" onclick="window.phWizSetProp('flavor','${esc(fl)}')"><span>${esc(fl)}</span>${sel ? '<span>✓</span>' : ''}</button>`;
                    }).join('')}
                </div>
            </div>
            <div class="ph-opt-group">
                <div class="ph-opt-label"><span>2. Chantilly onctueuse</span></div>
                <div class="ph-opt-grid">
                    ${['Avec Chantilly', 'Sans Chantilly'].map(function (ch) {
                        const sel = wiz.chantilly === ch;
                        return `<button type="button" class="ph-opt-btn ${sel ? 'selected' : ''}" onclick="window.phWizSetProp('chantilly','${esc(ch)}')"><span>${esc(ch)}</span>${sel ? '<span>✓</span>' : ''}</button>`;
                    }).join('')}
                </div>
            </div>
        `;
    }

    /* --- PLATS BISTROT & BOWLS --- */
    function renderBistrotStep() {
        return `
            ${renderRemovalsBlock(BISTROT_REMOVALS, '1. Adaptations gratuites')}
            ${renderExtrasCounterBlock(BISTROT_EXTRAS, '2. Suppléments Bistrot')}
            ${renderNoteBlock(['Bien chaud', 'Sauce à part', 'Sans poivre'], '3. Note au chef (optionnel)')}
        `;
    }

    /* --- FORMULES & MENUS PRÉCOMPOSÉS (FILTRAGE STRICT PAR TYPE DE MENU) --- */
    function detectFormulaSpec(prod) {
        const n = norm(prod.name);
        const target = Number(prod.price || 13.90);
        if (n.includes('smash') || n.includes('burger')) {
            return { mainCount: 1, mainFilter: 'burger', sideCount: 1, drinkCount: 1, largeDrink: false, dessertCount: 0, targetPrice: target };
        }
        if (n.includes('famille')) {
            return { mainCount: 3, mainFilter: 'pizza', sideCount: 0, drinkCount: 1, largeDrink: false, dessertCount: 0, targetPrice: target };
        }
        if (n.includes('duo')) {
            return { mainCount: 2, mainFilter: 'pizza', sideCount: 0, drinkCount: 2, largeDrink: false, dessertCount: 0, targetPrice: target };
        }
        return { mainCount: 1, mainFilter: 'pizza', sideCount: 0, drinkCount: 1, largeDrink: false, dessertCount: 0, targetPrice: target };
    }

    function renderFormulaStep(stepKey) {
        if (stepKey === 'f_mains') {
            const filterRole = (wiz.formulaSpec && wiz.formulaSpec.mainFilter) || 'pizza';
            const mains = catalog.filter(function (p) {
                return p.action === filterRole && p.stock_status !== 'outofstock';
            });
            const dishLabel = filterRole === 'burger' ? 'Burger Smash' : 'Pizza (Taille M - 31cm)';
            return wiz.fMains.map(function (picked, idx) {
                return `
                    <div class="ph-opt-group" id="ph-f-main-${idx}">
                        <div class="ph-opt-label">
                            <span>${dishLabel} #${idx + 1} (obligatoire)</span>
                            ${picked ? `<span style="color:#16A34A;">✓ ${esc(picked.name)}</span>` : '<span>À choisir</span>'}
                        </div>
                        <div class="ph-visual-grid">
                            ${mains.map(function (m) {
                                const sel = picked && Number(picked.id) === Number(m.id);
                                return `
                                    <button type="button" class="ph-visual-card ${sel ? 'selected' : ''}" onclick="window.phWizPickFormulaItem('fMains', ${idx}, ${Number(m.id) || 0})">
                                        <span class="ph-visual-check">✓</span>
                                        <img src="${esc(safeImgUrl(m.image))}" alt="${esc(m.name)}" loading="lazy" />
                                        <div style="min-width:0;">
                                            <div style="font-size:12.5px;font-weight:800;line-height:1.2;">${esc(m.name)}</div>
                                            <div style="font-size:10.5px;color:var(--ph-muted);margin-top:2px;">Inclus formule</div>
                                        </div>
                                    </button>
                                `;
                            }).join('')}
                        </div>
                    </div>
                `;
            }).join('');
        }

        if (stepKey === 'f_sides') {
            const allSides = getProductsByGroup('sides-entrees');
            const sides = allSides.filter(function (s) { return norm(s.name).includes('frite'); });
            const sidePool = sides.length ? sides : allSides;
            return wiz.fSides.map(function (picked, idx) {
                return `
                    <div class="ph-opt-group" id="ph-f-side-${idx}">
                        <div class="ph-opt-label">
                            <span>Accompagnement #${idx + 1} (obligatoire)</span>
                            ${picked ? `<span style="color:#16A34A;">✓ ${esc(picked.name)}</span>` : '<span>À choisir</span>'}
                        </div>
                        <div class="ph-visual-grid">
                            ${sidePool.map(function (s) {
                                const sel = picked && Number(picked.id) === Number(s.id);
                                return `
                                    <button type="button" class="ph-visual-card ${sel ? 'selected' : ''}" onclick="window.phWizPickFormulaItem('fSides', ${idx}, ${Number(s.id) || 0})">
                                        <span class="ph-visual-check">✓</span>
                                        <img src="${esc(safeImgUrl(s.image))}" alt="${esc(s.name)}" loading="lazy" />
                                        <div style="min-width:0;">
                                            <div style="font-size:12.5px;font-weight:800;line-height:1.2;">${esc(s.name)}</div>
                                        </div>
                                    </button>
                                `;
                            }).join('')}
                        </div>
                    </div>
                `;
            }).join('');
        }

        if (stepKey === 'f_drinks') {
            const drinks = getMenuDrinks(wiz.formulaSpec.largeDrink);
            return wiz.fDrinks.map(function (picked, idx) {
                return `
                    <div class="ph-opt-group" id="ph-f-drink-${idx}">
                        <div class="ph-opt-label">
                            <span>Boisson #${idx + 1} ${wiz.formulaSpec.largeDrink ? '(Format 1.25L)' : '(33cl / 50cl)'}</span>
                            ${picked ? `<span style="color:#16A34A;">✓ ${esc(picked.name)}</span>` : '<span>À choisir</span>'}
                        </div>
                        <div class="ph-visual-grid">
                            ${drinks.map(function (d) {
                                const sel = picked && Number(picked.id) === Number(d.id);
                                return `
                                    <button type="button" class="ph-visual-card ${sel ? 'selected' : ''}" onclick="window.phWizPickFormulaItem('fDrinks', ${idx}, ${Number(d.id) || 0})">
                                        <span class="ph-visual-check">✓</span>
                                        <img src="${esc(safeImgUrl(d.image))}" alt="${esc(d.name)}" loading="lazy" />
                                        <div style="min-width:0;">
                                            <div style="font-size:12.5px;font-weight:800;line-height:1.2;">${esc(d.name)}</div>
                                        </div>
                                    </button>
                                `;
                            }).join('')}
                        </div>
                    </div>
                `;
            }).join('');
        }

        if (stepKey === 'f_desserts') {
            const desserts = getProductsByGroup('desserts');
            return wiz.fDesserts.map(function (picked, idx) {
                return `
                    <div class="ph-opt-group" id="ph-f-dessert-${idx}">
                        <div class="ph-opt-label">
                            <span>Dessert inclus #${idx + 1}</span>
                            ${picked ? `<span style="color:#16A34A;">✓ ${esc(picked.name)}</span>` : '<span>À choisir</span>'}
                        </div>
                        <div class="ph-visual-grid">
                            ${desserts.map(function (ds) {
                                const sel = picked && Number(picked.id) === Number(ds.id);
                                return `
                                    <button type="button" class="ph-visual-card ${sel ? 'selected' : ''}" onclick="window.phWizPickFormulaItem('fDesserts', ${idx}, ${Number(ds.id) || 0})">
                                        <span class="ph-visual-check">✓</span>
                                        <img src="${esc(safeImgUrl(ds.image))}" alt="${esc(ds.name)}" loading="lazy" />
                                        <div style="min-width:0;">
                                            <div style="font-size:12.5px;font-weight:800;line-height:1.2;">${esc(ds.name)}</div>
                                        </div>
                                    </button>
                                `;
                            }).join('')}
                        </div>
                    </div>
                `;
            }).join('');
        }
        return '';
    }

    /* ===================================================================
       ACTIONS INTERACTIVES DU WIZARD
       =================================================================== */
    let wizAutoAdvanceTimer = null;
    function clearWizAutoAdvance() {
        if (wizAutoAdvanceTimer) {
            clearTimeout(wizAutoAdvanceTimer);
            wizAutoAdvanceTimer = null;
        }
    }
    function scheduleWizAutoAdvance(expectedStepIdx) {
        clearWizAutoAdvance();
        wizAutoAdvanceTimer = setTimeout(function () {
            wizAutoAdvanceTimer = null;
            if (!wiz || wiz.stepIdx !== expectedStepIdx) return;
            const steps = getWizardSteps();
            if (wiz.stepIdx < steps.length - 1) {
                wiz.stepIdx += 1;
                renderWizardStep('next');
            }
        }, 250);
    }

    window.phWizSetMenuMode = function (isMenu) {
        if (!wiz) return;
        clearWizAutoAdvance();
        wiz.isMenu = Boolean(isMenu);
        renderWizardStep('stay');
        if (!wiz.isMenu) {
            scheduleWizAutoAdvance(wiz.stepIdx);
        }
    };
    window.phWizSetMenuTier = function (tierId) {
        if (!wiz) return;
        wiz.menuTier = tierId;
        renderWizardStep('stay');
        scheduleWizAutoAdvance(wiz.stepIdx);
    };
    window.phWizSetProp = function (prop, val) {
        if (!wiz) return;
        wiz[prop] = val;
        renderWizardStep('stay');
    };
    window.phWizToggleBurgerSauce = function (sc) {
        if (!wiz) return;
        if (!Array.isArray(wiz.burgerSauces)) wiz.burgerSauces = [];
        const i = wiz.burgerSauces.indexOf(sc);
        if (i >= 0) {
            wiz.burgerSauces.splice(i, 1);
        } else {
            if (wiz.burgerSauces.length >= 2) wiz.burgerSauces.shift();
            wiz.burgerSauces.push(sc);
        }
        wiz.mainSauce = wiz.burgerSauces.join(', ');
        renderWizardStep('stay');
    };
    window.phWizToggleRemoval = function (rem) {
        if (!wiz) return;
        const idx = wiz.removals.indexOf(rem);
        if (idx >= 0) wiz.removals.splice(idx, 1);
        else wiz.removals.push(rem);
        renderWizardStep('stay');
    };
    window.phWizAdjExtra = function (name, price, delta) {
        if (!wiz) return;
        if (!wiz.extras[name]) wiz.extras[name] = { price: Number(price), qty: 0 };
        wiz.extras[name].qty = Math.max(0, Math.min(5, wiz.extras[name].qty + delta));
        if (wiz.extras[name].qty === 0) delete wiz.extras[name];
        renderWizardStep('stay');
    };
    window.phWizSetNote = function (val) {
        if (wiz) wiz.note = val;
    };
    window.phWizAppendNote = function (txt) {
        if (!wiz) return;
        const cur = (wiz.note || '').trim();
        wiz.note = cur ? (cur.includes(txt) ? cur : cur + ', ' + txt) : txt;
        const inp = document.getElementById('ph-wiz-note-input');
        if (inp) inp.value = wiz.note;
    };
    window.phWizPickMenuSide = function (id, name, extra) {
        if (!wiz) return;
        wiz.menuSide = { id: id, name: name, extra: Number(extra || 0) };
        clearWizError();
        renderWizardStep('stay');
        scheduleWizAutoAdvance(wiz.stepIdx);
    };
    window.phWizPickMenuDrink = function (id) {
        if (!wiz) return;
        const d = findProduct(id);
        if (d) wiz.menuDrink = d;
        clearWizError();
        renderWizardStep('stay');
        scheduleWizAutoAdvance(wiz.stepIdx);
    };
    window.phWizToggleIncludedSauce = function (name, maxInc) {
        if (!wiz) return;
        const arr = wiz.includedSauces || [];
        const existingIdx = arr.indexOf(name);
        if (maxInc === 1) {
            wiz.includedSauces = [name];
        } else if (existingIdx >= 0 && arr.length >= maxInc) {
            arr.splice(existingIdx, 1);
        } else if (arr.length < maxInc) {
            arr.push(name);
        } else {
            arr.shift();
            arr.push(name);
        }
        clearWizError();
        renderWizardStep('stay');
    };
    window.phWizAdjExtraSauce = function (name, delta) {
        if (!wiz) return;
        if (!wiz.extraSauces[name]) wiz.extraSauces[name] = { qty: 0 };
        wiz.extraSauces[name].qty = Math.max(0, Math.min(6, wiz.extraSauces[name].qty + delta));
        if (wiz.extraSauces[name].qty === 0) delete wiz.extraSauces[name];
        renderWizardStep('stay');
    };
    window.phWizPickFormulaItem = function (field, idx, pid) {
        if (!wiz || !Array.isArray(wiz[field])) return;
        const p = findProduct(pid);
        if (p) wiz[field][idx] = p;
        clearWizError();
        renderWizardStep('stay');
    };

    function validateCurrentStep() {
        const steps = getWizardSteps();
        const cur = steps[wiz.stepIdx] || steps[0];

        if (wiz.kind === 'main') {
            if (cur.key === 'customize' && wiz.dishType !== 'pizza' && wiz.prod.has_beef && !wiz.cooking) {
                showWizError('Veuillez choisir la cuisson de votre steak pur bœuf.', 'ph-grp-cooking');
                return false;
            }
            if (cur.key === 'side' && !wiz.menuSide) {
                showWizError('Choisissez votre accompagnement pour poursuivre le menu.', 'ph-grp-menu-side');
                return false;
            }
            if (cur.key === 'drink' && !wiz.menuDrink) {
                showWizError('Sélectionnez votre boisson fraîche pour continuer.', 'ph-grp-menu-drink');
                return false;
            }
            if (cur.key === 'sauces' && (wiz.includedSauces || []).length < 2) {
                showWizError('Sélectionnez vos 2 sauces incluses (vous pouvez cliquer 2 fois sur la même).', 'ph-grp-inc-sauces');
                return false;
            }
        } else if (wiz.kind === 'side') {
            const req = Number(wiz.prod.sauces_included || 1);
            if ((wiz.includedSauces || []).length < req) {
                showWizError('Sélectionnez ' + req + ' sauce(s) incluse(s) avant d\'ajouter au panier.', 'ph-grp-inc-sauces');
                return false;
            }
        } else if (wiz.kind === 'dessert_custom') {
            if (!wiz.flavor) {
                showWizError('Sélectionnez votre parfum / nappage.', 'ph-grp-flavor');
                return false;
            }
        } else if (wiz.kind === 'formula') {
            if (cur.key === 'f_mains') {
                const miss = wiz.fMains.findIndex(function (x) { return !x; });
                if (miss >= 0) {
                    showWizError('Choisissez votre plat principal #' + (miss + 1) + '.', 'ph-f-main-' + miss);
                    return false;
                }
            } else if (cur.key === 'f_sides') {
                const miss = wiz.fSides.findIndex(function (x) { return !x; });
                if (miss >= 0) {
                    showWizError('Choisissez votre accompagnement #' + (miss + 1) + '.', 'ph-f-side-' + miss);
                    return false;
                }
            } else if (cur.key === 'f_drinks') {
                const miss = wiz.fDrinks.findIndex(function (x) { return !x; });
                if (miss >= 0) {
                    showWizError('Sélectionnez votre boisson #' + (miss + 1) + '.', 'ph-f-drink-' + miss);
                    return false;
                }
            } else if (cur.key === 'f_desserts') {
                const miss = wiz.fDesserts.findIndex(function (x) { return !x; });
                if (miss >= 0) {
                    showWizError('Sélectionnez votre dessert inclus.', 'ph-f-dessert-' + miss);
                    return false;
                }
            }
        }
        return true;
    }

    function commitWizardToCart() {
        const finalPrice = computeWizardPrice();
        const prod = wiz.prod;
        const uid = 'w_' + Date.now() + '_' + Math.floor(Math.random() * 999);

        if (wiz.kind === 'main') {
            const tier = MENU_TIERS.find(function (t) { return t.id === wiz.menuTier; });
            const sz = wiz.dishType === 'pizza' ? PIZZA_SIZES.find(function (x) { return x.id === wiz.sizeId; }) : null;
            const cr = wiz.dishType === 'pizza' ? PIZZA_CRUSTS.find(function (x) { return x.id === wiz.crustId; }) : null;
            const bs = wiz.dishType === 'pizza' ? PIZZA_BASES.find(function (x) { return x.id === wiz.baseId; }) : null;
            const extrasList = formatExtrasArray(wiz.extras);
            const extraSaucesList = formatExtrasArray(wiz.extraSauces).map(function (s) { return 'Sauce ' + s; });
            const allExtras = extrasList.concat(extraSaucesList);

            cart.push({
                uid: uid,
                productId: prod.id,
                name: prod.name,
                filterGroup: prod.filter_group,
                image: prod.image,
                unitBasePrice: Number(prod.price || 0),
                price: finalPrice,
                qty: 1,
                skip_oven: false,
                menuTierLabel: wiz.isMenu ? (tier ? tier.label : 'Menu Normal') : '',
                menuSide: wiz.isMenu && wiz.menuSide ? wiz.menuSide.name : '',
                menuDrink: wiz.isMenu && wiz.menuDrink ? wiz.menuDrink.name : '',
                size: sz ? sz.label : '',
                crust: cr ? cr.label : '',
                base: bs ? bs.label : '',
                cooking: wiz.dishType !== 'pizza' && prod.has_beef ? wiz.cooking : '',
                includedSauce: wiz.dishType !== 'pizza' ? (wiz.mainSauce || '') : '',
                includedSauces: wiz.isMenu ? [].concat(wiz.includedSauces || []) : [],
                removals: [].concat(wiz.removals || []),
                extras: allExtras,
                note: (wiz.note || '').trim()
            });
            saveCart();
            const labelToast = wiz.isMenu ? (prod.name + ' (' + (tier ? tier.label : 'Menu') + ') ajouté') : (prod.name + ' ajouté');
            window.phTriggerFlyToCart(wizNextBtn, prod.image);
            closeWizard();
            showToast(labelToast, prod.image, false);
            return;
        }

        if (wiz.kind === 'bistrot') {
            cart.push({
                uid: uid,
                productId: prod.id,
                name: prod.name,
                filterGroup: prod.filter_group,
                image: prod.image,
                unitBasePrice: Number(prod.price || 0),
                price: finalPrice,
                qty: 1,
                skip_oven: Boolean(prod.skip_oven),
                removals: [].concat(wiz.removals || []),
                extras: formatExtrasArray(wiz.extras),
                note: (wiz.note || '').trim()
            });
            saveCart();
            window.phTriggerFlyToCart(wizNextBtn, prod.image);
            closeWizard();
            showToast(prod.name + ' ajouté au panier', prod.image, false);
            return;
        }

        if (wiz.kind === 'side') {
            cart.push({
                uid: uid,
                productId: prod.id,
                name: prod.name,
                filterGroup: prod.filter_group,
                image: prod.image,
                unitBasePrice: Number(prod.price || 0),
                price: finalPrice,
                qty: 1,
                skip_oven: false,
                includedSauces: [].concat(wiz.includedSauces || []),
                includedSauce: (wiz.includedSauces || []).join(', '),
                extras: formatExtrasArray(wiz.extraSauces).map(function (s) { return 'Sauce ' + s; }),
                removals: [],
                note: ''
            });
            saveCart();
            window.phTriggerFlyToCart(wizNextBtn, prod.image);
            closeWizard();
            showToast(prod.name + ' ajouté au panier', prod.image, false);
            return;
        }

        if (wiz.kind === 'dessert_custom') {
            cart.push({
                uid: uid,
                productId: prod.id,
                name: prod.name + ' (' + wiz.flavor + ')',
                filterGroup: prod.filter_group,
                image: prod.image,
                unitBasePrice: Number(prod.price || 0),
                price: finalPrice,
                qty: 1,
                skip_oven: true,
                flavor: wiz.flavor,
                chantilly: wiz.chantilly,
                extras: [wiz.flavor, wiz.chantilly],
                removals: [],
                note: ''
            });
            saveCart();
            window.phTriggerFlyToCart(wizNextBtn, prod.image);
            closeWizard();
            showToast(prod.name + ' ajouté au panier', prod.image, false);
            return;
        }

        if (wiz.kind === 'formula') {
            const bid = 'b_' + Date.now();
            const target = Number(wiz.formulaSpec.targetPrice || prod.price || 15.90);
            const itemsToAdd = [];

            wiz.fMains.forEach(function (m) {
                itemsToAdd.push({
                    productId: m.id, name: m.name, filterGroup: m.filter_group, image: m.image,
                    unitBasePrice: Number(m.price || 0), price: Number(m.price || 0), qty: 1,
                    skip_oven: false, bundleId: bid, bundleName: prod.name, bundleTargetPrice: target,
                    removals: [], extras: [], note: ''
                });
            });
            wiz.fSides.forEach(function (sd) {
                itemsToAdd.push({
                    productId: sd.id, name: sd.name, filterGroup: sd.filter_group, image: sd.image,
                    unitBasePrice: Number(sd.price || 0), price: Number(sd.price || 0), qty: 1,
                    skip_oven: false, bundleId: bid, bundleName: prod.name, bundleTargetPrice: target,
                    removals: [], extras: [], note: ''
                });
            });
            wiz.fDrinks.forEach(function (dr) {
                itemsToAdd.push({
                    productId: dr.id, name: dr.name, filterGroup: dr.filter_group, image: dr.image,
                    unitBasePrice: Number(dr.price || 0), price: Number(dr.price || 0), qty: 1,
                    skip_oven: true, bundleId: bid, bundleName: prod.name, bundleTargetPrice: target,
                    removals: [], extras: [], note: ''
                });
            });
            wiz.fDesserts.forEach(function (ds) {
                itemsToAdd.push({
                    productId: ds.id, name: ds.name, filterGroup: ds.filter_group, image: ds.image,
                    unitBasePrice: Number(ds.price || 0), price: Number(ds.price || 0), qty: 1,
                    skip_oven: Boolean(ds.skip_oven), bundleId: bid, bundleName: prod.name, bundleTargetPrice: target,
                    removals: [], extras: [], note: ''
                });
            });

            itemsToAdd.forEach(function (it, idx) {
                cart.push(Object.assign({ uid: bid + '_' + idx }, it));
            });
            saveCart();
            window.phTriggerFlyToCart(wizNextBtn, prod.image);
            closeWizard();
            showToast(prod.name + ' ajouté au panier', prod.image, false);
        }
    }

    if (wizPrevBtn) {
        wizPrevBtn.addEventListener('click', function () {
            clearWizAutoAdvance();
            if (!wiz || wiz.stepIdx <= 0) return;
            wiz.stepIdx -= 1;
            renderWizardStep('prev');
        });
    }
    if (wizNextBtn) {
        wizNextBtn.addEventListener('click', function () {
            clearWizAutoAdvance();
            if (!wiz) return;
            if (!validateCurrentStep()) return;
            const steps = getWizardSteps();
            if (wiz.stepIdx < steps.length - 1) {
                wiz.stepIdx += 1;
                renderWizardStep('next');
            } else {
                commitWizardToCart();
            }
        });
    }

    /* ===================================================================
       POINT D'ENTRÉE PRINCIPAL AU CLIC SUR UN PRODUIT
       =================================================================== */
    window.phOpenProductAction = function (productId, triggerEl) {
        const prod = findProduct(productId);
        if (!prod || prod.stock_status === 'outofstock') return;
        lastTriggerEl = triggerEl || document.querySelector('[data-ph-id="' + productId + '"]');

        const act = prod.action || 'direct';
        if (act === 'direct') {
            addDirectProductToCart(prod, triggerEl || lastTriggerEl);
            return;
        }

        if (wizTitle) wizTitle.textContent = prod.name;
        if (wizSub) wizSub.textContent = 'À partir de ' + fmtEur(prod.price) + (prod.desc ? ' • ' + prod.desc.slice(0, 62) : '');
        if (wizThumb) {
            if (prod.image) { wizThumb.src = prod.image; wizThumb.style.display = 'block'; }
            else { wizThumb.style.display = 'none'; }
        }

        if (act === 'pizza' || act === 'burger' || act === 'panuozzo') {
            const isCreme = norm(prod.name + ' ' + prod.desc).includes('creme') || norm(prod.name).includes('chevre') || norm(prod.name).includes('truffe');
            const defSide = getMenuSideOptions()[0] || { id: 0, name: 'Frites Maison', extra: 0 };
            const defDrink = getMenuDrinks(false)[0] || null;
            wiz = {
                kind: 'main',
                dishType: act,
                prod: prod,
                stepIdx: 0,
                isMenu: false,
                menuTier: 'normal',
                sizeId: '31cm',
                crustId: 'napolitaine',
                baseId: isCreme ? 'creme' : 'tomate',
                cooking: prod.has_beef ? 'À point' : '',
                mainSauce: '',
                burgerSauces: [],
                removals: [],
                extras: {},
                menuSide: defSide,
                menuDrink: defDrink,
                includedSauces: ['Algérienne', 'Biggy'],
                extraSauces: {},
                note: ''
            };
        } else if (act === 'bistrot') {
            wiz = { kind: 'bistrot', prod: prod, stepIdx: 0, removals: [], extras: {}, note: '' };
        } else if (act === 'side') {
            const reqS = Math.max(1, Number(prod.sauces_included || 3));
            const defaultBoxSauces = ['Algérienne', 'Biggy', 'Barbecue'].slice(0, reqS);
            wiz = { kind: 'side', prod: prod, stepIdx: 0, includedSauces: defaultBoxSauces, extraSauces: {} };
        } else if (act === 'dessert_custom') {
            const isSundae = norm(prod.name).includes('sundae');
            wiz = {
                kind: 'dessert_custom',
                prod: prod,
                stepIdx: 0,
                flavor: isSundae ? SUNDAE_TOPPINGS[0] : MILKSHAKE_FLAVORS[0],
                chantilly: 'Avec Chantilly'
            };
        } else if (act === 'formula') {
            const spec = detectFormulaSpec(prod);
            const mainsPool = catalog.filter(function (p) { return p.action === spec.mainFilter && p.stock_status !== 'outofstock'; });
            const sidesPool = getProductsByGroup('sides-entrees').filter(function (s) { return norm(s.name).includes('frite'); });
            const drinksPool = getMenuDrinks(spec.largeDrink);
            const dessertsPool = getProductsByGroup('desserts');
            wiz = {
                kind: 'formula',
                prod: prod,
                stepIdx: 0,
                formulaSpec: spec,
                fMains: Array(spec.mainCount).fill(null).map(function (_, i) { return mainsPool[i % Math.max(1, mainsPool.length)] || null; }),
                fSides: Array(spec.sideCount).fill(null).map(function (_, i) { return (sidesPool[i] || sidesPool[0]) || null; }),
                fDrinks: Array(spec.drinkCount).fill(null).map(function (_, i) { return drinksPool[i % Math.max(1, drinksPool.length)] || null; }),
                fDesserts: Array(spec.dessertCount).fill(null).map(function () { return dessertsPool[0] || null; })
            };
        }

        window._phSavedScrollY = window.scrollY || window.pageYOffset || 0;
        renderWizardStep('next');
        if (wizBackdrop) {
            wizBackdrop.classList.add('open');
            wizBackdrop.setAttribute('aria-hidden', 'false');
        }
    };

    /* ===================================================================
       TIROIR PANIER INTELLIGENT, QUANTITÉS & VALIDATION KDS
       =================================================================== */
    const cartDrawer = document.getElementById('ph-cart-drawer');

    window.phSetCartService = function (type) {
        cartServiceType = type;
        const tEl = document.getElementById('ph-svc-take');
        const dEl = document.getElementById('ph-svc-dine');
        const lEl = document.getElementById('ph-svc-delivery');
        if (tEl) tEl.classList.toggle('selected', type === 'À Emporter');
        if (dEl) dEl.classList.toggle('selected', type === 'Sur Place');
        if (lEl) lEl.classList.toggle('selected', type === 'Livraison');
        const tblGrp = document.getElementById('ph-grp-table');
        const adrGrp = document.getElementById('ph-grp-address');
        if (tblGrp) tblGrp.style.display = (type === 'Sur Place') ? 'block' : 'none';
        if (adrGrp) adrGrp.style.display = (type === 'Livraison') ? 'block' : 'none';
        document.querySelectorAll('.js-ph-svc-btn').forEach(function (b) {
            b.classList.toggle('active', b.getAttribute('data-svc') === type);
        });
    };

    window.phChangeQty = function (uid, delta) {
        const idx = cart.findIndex(function (i) { return i.uid === uid; });
        if (idx < 0) return;
        const item = cart[idx];
        if (item.bundleId && delta < 0 && item.qty <= 1) {
            cart = cart.filter(function (x) { return x.bundleId !== item.bundleId; });
        } else {
            item.qty += delta;
            if (item.qty <= 0) cart.splice(idx, 1);
        }
        saveCart();
        renderCartDrawer();
    };

    window.phRemoveCartItem = function (uid) {
        const row = document.querySelector('.ph-cart-row[data-uid="' + uid + '"]');
        const doRemove = function () {
            const item = cart.find(function (i) { return i.uid === uid; });
            if (!item) return;
            if (item.bundleId) cart = cart.filter(function (x) { return x.bundleId !== item.bundleId; });
            else cart = cart.filter(function (x) { return x.uid !== uid; });
            saveCart();
            renderCartDrawer();
        };
        if (row && !prefersReducedMotion()) {
            row.classList.add('is-removing');
            setTimeout(doRemove, 180);
        } else {
            doRemove();
        }
    };

    function renderCartDrawer() {
        const listEl = document.getElementById('ph-cart-items-list');
        const fieldsEl = document.getElementById('ph-cart-checkout-fields');
        const footEl = document.getElementById('ph-cart-foot');
        const totalsEl = document.getElementById('ph-cart-totals-box');
        const finalEl = document.getElementById('ph-cart-final-total');
        const upsellWrap = document.getElementById('ph-cart-upsell');
        const upsellRail = document.getElementById('ph-cart-upsell-rail');
        const errEl = document.getElementById('ph-cart-error');
        if (errEl) errEl.style.display = 'none';
        if (!listEl) return;

        if (!cart.length) {
            listEl.innerHTML = '<div style="text-align:center;padding:42px 16px;color:var(--ph-muted);font-weight:600;font-size:14px;">Votre panier est vide.<br><span style="font-size:12.5px;opacity:0.85;">Parcourez la carte pour composer votre commande.</span></div>';
            if (fieldsEl) fieldsEl.style.display = 'none';
            if (footEl) footEl.style.display = 'none';
            if (upsellWrap) upsellWrap.style.display = 'none';
            return;
        }

        const sucEl = document.getElementById('ph-cart-success');
        if (sucEl) sucEl.style.display = 'none';
        if (fieldsEl) fieldsEl.style.display = 'block';
        if (footEl) footEl.style.display = 'block';

        listEl.innerHTML = cart.map(function (i) {
            const optsMeta = [i.size, i.crust, i.base, i.flavor, i.chantilly].filter(Boolean).join(' • ');
            const saucesText = (i.includedSauces && i.includedSauces.length)
                ? i.includedSauces.join(', ')
                : (i.includedSauce || '');
            const hasMenuBlock = Boolean(i.menuTierLabel || i.menuSide || i.menuDrink);

            return `
                <div class="ph-cart-row" data-uid="${esc(i.uid)}">
                    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
                        <div style="min-width:0;flex:1;">
                            <div style="font-weight:800;font-size:14.5px;line-height:1.25;">
                                ${esc(i.name)}
                                ${i.menuTierLabel ? `<span class="ph-tag-pill ph-tag-amber" style="margin-left:5px;">${esc(i.menuTierLabel)}</span>` : ''}
                                ${i.bundleName ? `<span class="ph-tag-pill ph-tag-neutral" style="margin-left:5px;">${esc(i.bundleName)}</span>` : ''}
                            </div>
                            ${optsMeta ? `<div style="font-size:12px;color:var(--ph-muted);margin-top:3px;">${esc(optsMeta)}</div>` : ''}
                            ${i.cooking ? `<div class="ph-tag-list"><span class="ph-tag-pill ph-tag-amber">Cuisson : ${esc(i.cooking)}</span></div>` : ''}
                            ${hasMenuBlock ? `
                                <div class="ph-menu-subitems">
                                    ${i.menuSide ? `<div>↳ <strong>Accompagnement :</strong> ${esc(i.menuSide)}</div>` : ''}
                                    ${i.menuDrink ? `<div>↳ <strong>Boisson :</strong> ${esc(i.menuDrink)}</div>` : ''}
                                    ${saucesText ? `<div>↳ <strong>Sauces incluses :</strong> ${esc(saucesText)}</div>` : ''}
                                </div>
                            ` : (saucesText ? `<div style="font-size:12px;color:var(--ph-muted);margin-top:2px;">Sauce : ${esc(saucesText)}</div>` : '')}
                            ${(i.removals && i.removals.length) ? `<div class="ph-tag-list">${i.removals.map(function (r) { return `<span class="ph-tag-pill ph-tag-red">${esc(r)}</span>`; }).join('')}</div>` : ''}
                            ${(i.extras && i.extras.length) ? `<div class="ph-tag-list">${i.extras.map(function (ex) { return `<span class="ph-tag-pill ph-tag-green">+ ${esc(ex)}</span>`; }).join('')}</div>` : ''}
                            ${i.note ? `<div style="font-size:11.5px;font-weight:700;margin-top:6px;color:var(--brand-primary);">Note : ${esc(i.note)}</div>` : ''}
                        </div>
                        <strong style="font-size:14.5px;white-space:nowrap;">${fmtEur(i.price * i.qty)}</strong>
                    </div>
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;">
                        <div class="ph-qty-box">
                            <button type="button" class="ph-qty-btn" data-ph-qty-uid="${esc(i.uid)}" data-ph-qty-delta="-1">-</button>
                            <span style="font-size:13px;font-weight:800;min-width:18px;text-align:center;">${i.qty}</span>
                            <button type="button" class="ph-qty-btn" data-ph-qty-uid="${esc(i.uid)}" data-ph-qty-delta="1">+</button>
                        </div>
                        <button type="button" data-ph-remove-uid="${esc(i.uid)}" style="background:none;border:none;color:#DC2626;font-size:12px;font-weight:700;cursor:pointer;">Supprimer</button>
                    </div>
                </div>
            `;
        }).join('');

        // Module Upsell Intelligent
        const upsells = buildSmartUpsellSuggestions();
        if (upsellWrap && upsellRail) {
            if (upsells.length) {
                upsellWrap.style.display = 'block';
                upsellRail.innerHTML = upsells.map(function (u) {
                    return `
                        <div class="ph-upsell-card">
                            <img src="${esc(safeImgUrl(u.prod.image))}" alt="${esc(u.prod.name)}" loading="lazy" />
                            <span style="font-size:10px;font-weight:800;color:var(--brand-primary);text-transform:uppercase;">${esc(u.badge)}</span>
                            <div class="ph-upsell-name">${esc(u.prod.name)}</div>
                            <div class="ph-upsell-foot">
                                <strong style="font-size:12.5px;">${fmtEur(u.prod.price)}</strong>
                                <button type="button" class="ph-upsell-add" onclick="window.phUpsellOneClickAdd(this, ${Number(u.prod.id) || 0})">+ Ajouter</button>
                            </div>
                        </div>
                    `;
                }).join('');
            } else {
                upsellWrap.style.display = 'none';
            }
        }

        const s = computeCartSummary();
        if (totalsEl) {
            const breakdownHtml = (s.breakdown || []).map(function (b) {
                return `<div style="display:flex;justify-content:space-between;color:#16A34A;font-weight:800;margin-bottom:4px;"><span>${esc(b.label)}</span><span>-${fmtEur(b.amount)}</span></div>`;
            }).join('');
            const freeHtml = s.freeItemReward
                ? `<div style="display:flex;justify-content:space-between;color:#15803D;font-weight:800;margin-bottom:4px;"><span>Offert</span><span>${esc(s.freeItemReward)}</span></div>`
                : '';
            totalsEl.innerHTML = `
                <div style="display:flex;justify-content:space-between;color:var(--ph-muted);margin-bottom:4px;"><span>Sous-total</span><span>${fmtEur(s.subtotal)}</span></div>
                ${breakdownHtml}
                ${freeHtml}
                <div style="display:flex;justify-content:space-between;font-weight:900;font-size:16.5px;"><span>Total TTC</span><span>${fmtEur(s.total)}</span></div>
            `;
        }
        if (finalEl) {
            if (window.PHMotion && typeof window.PHMotion.animatePrice === 'function') {
                window.PHMotion.animatePrice(finalEl, s.total, fmtEur);
            } else {
                finalEl.textContent = fmtEur(s.total);
            }
        }
        if (document.getElementById('ph-client-pay') && document.getElementById('ph-client-pay').value === 'online_cb') {
            refreshStripeBox();
        }
    }

    /* ===================================================================
       MODULES ENTERPRISE v4.0 : CRÉNEAUX / PAUSE RUSH, PROMOS, FIDÉLITÉ, STRIPE
       =================================================================== */
    function applyServiceStateUI() {
        const etaMin = Math.max(5, Number(serviceState.prep_time_minutes || 20));
        const paused = Boolean(serviceState.orders_paused);
        const pauseMsg = serviceState.pause_message || 'Forte affluence en cuisine — reprise des commandes dans quelques minutes.';

        const etaPill = document.getElementById('ph-cart-eta-pill');
        if (etaPill) {
            etaPill.textContent = paused ? '● Fermé' : ('~' + etaMin + ' min');
            etaPill.style.background = paused ? 'rgba(220,38,38,0.16)' : '';
            etaPill.style.color = paused ? '#DC2626' : '';
        }
        const slotEta = document.getElementById('ph-slot-eta-label');
        if (slotEta) slotEta.textContent = '~' + etaMin + ' min';

        const globalBar = document.getElementById('ph-global-pause-bar');
        if (globalBar) {
            globalBar.style.display = paused ? 'inline-flex' : 'none';
            globalBar.textContent = '' + pauseMsg;
        }
        const cartBanner = document.getElementById('ph-cart-pause-banner');
        if (cartBanner) {
            cartBanner.style.display = paused ? 'block' : 'none';
            cartBanner.textContent = '' + pauseMsg;
        }

        const sel = document.getElementById('ph-slot-select');
        if (sel && Array.isArray(serviceState.slots)) {
            const avail = serviceState.slots.filter(function (sl) { return sl.available !== false; });
            if (!avail.length) {
                sel.innerHTML = '<option value="">Aucun créneau disponible pour le moment</option>';
            } else {
                sel.innerHTML = '<option value="">-- Choisissez une heure de retrait --</option>' + avail.map(function (sl) {
                    const tag = sl.tomorrow ? ' (Demain)' : '';
                    const rem = typeof sl.remaining === 'number' ? (' • ' + sl.remaining + ' place(s)') : '';
                    return '<option value="' + esc(sl.label) + '"' + (selectedSlot === sl.label ? ' selected' : '') + '>' + esc(sl.label + tag + rem) + '</option>';
                }).join('');
            }
        }
    }

    async function fetchServiceSlots() {
        const url = nodeApiUrl('/api/service/slots');
        if (!url) return;
        try {
            const res = await fetch(url, { cache: 'no-store' });
            if (!res.ok) return;
            const data = await res.json();
            if (data) {
                serviceState.prep_time_minutes = Number(data.prep_time_minutes || 20);
                serviceState.orders_paused = Boolean(data.orders_paused);
                if (data.pause_message) serviceState.pause_message = String(data.pause_message);
                if (Array.isArray(data.slots)) serviceState.slots = data.slots;
                applyServiceStateUI();
            }
        } catch (e) {}
    }

    window.phSetSlotMode = function (mode) {
        selectedSlotMode = mode === 'slot' ? 'slot' : 'asap';
        const bAsap = document.getElementById('ph-slot-asap-btn');
        const bSched = document.getElementById('ph-slot-sched-btn');
        const sel = document.getElementById('ph-slot-select');
        if (bAsap) bAsap.classList.toggle('selected', selectedSlotMode === 'asap');
        if (bSched) bSched.classList.toggle('selected', selectedSlotMode === 'slot');
        if (sel) sel.style.display = selectedSlotMode === 'slot' ? 'block' : 'none';
        if (selectedSlotMode === 'asap') selectedSlot = '';
        else if (sel && !selectedSlot && sel.options.length > 1) {
            sel.selectedIndex = 1;
            selectedSlot = sel.value;
        }
    };

    window.phSelectSlot = function (val) {
        selectedSlot = String(val || '').trim();
    };

    async function evaluateAutoPromosSilently() {
        const url = nodeApiUrl('/api/promos/validate');
        if (!url || !cart.length) return;
        const baseSubtotal = Math.max(0, cart.reduce(function (s, i) { return s + (Number(i.price || 0) * (Number(i.qty) || 1)); }, 0));
        const currentCode = appliedPromo && appliedPromo.code ? appliedPromo.code : '';
        try {
            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code: currentCode, subtotal: baseSubtotal })
            });
            const data = await res.json();
            if (res.ok && data && data.valid) {
                if (data.total_discount > 0 || data.free_item_reward) {
                    appliedPromo = data;
                    const badge = document.getElementById('ph-promo-auto-badge');
                    if (badge) badge.textContent = (data.labels && data.labels.length) ? data.labels[0] : '';
                    renderCartDrawer();
                } else if (!currentCode) {
                    appliedPromo = null;
                }
            }
        } catch (e) {}
    }

    window.phApplyStorefrontPromo = async function () {
        const inp = document.getElementById('ph-promo-input');
        const msg = document.getElementById('ph-promo-msg');
        if (!inp || !msg) return;
        const code = inp.value.trim().toUpperCase();
        const url = nodeApiUrl('/api/promos/validate');
        if (!url) {
            msg.style.display = 'block';
            msg.style.color = '#DC2626';
            msg.textContent = 'Service promo indisponible.';
            return;
        }
        const rawSub = cart.reduce(function (s, i) { return s + (Number(i.price || 0) * (Number(i.qty) || 1)); }, 0);
        try {
            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code: code, subtotal: rawSub })
            });
            const data = await res.json();
            if (!res.ok || !data.valid) {
                appliedPromo = null;
                msg.style.display = 'block';
                msg.style.color = '#DC2626';
                msg.textContent = (data && data.error) || 'Code promo invalide.';
                renderCartDrawer();
                return;
            }
            appliedPromo = data;
            msg.style.display = 'block';
            msg.style.color = '#15803D';
            msg.textContent = '✓ ' + ((data.labels && data.labels.length) ? data.labels.join(' • ') : 'Remise appliquée');
            renderCartDrawer();
        } catch (e) {
            msg.style.display = 'block';
            msg.style.color = '#DC2626';
            msg.textContent = 'Impossible de vérifier le code promo.';
        }
    };

    window.phOnPhoneInput = function (val) {
        clearTimeout(loyaltyLookupTimer);
        const digits = String(val || '').replace(/\D/g, '');
        if (digits.length >= 10) {
            loyaltyLookupTimer = setTimeout(function () { window.phCheckStorefrontLoyalty(true); }, 450);
        }
    };

    window.phCheckStorefrontLoyalty = async function (silent) {
        const inp = document.getElementById('ph-client-phone');
        const stEl = document.getElementById('ph-loyalty-status');
        const wrap = document.getElementById('ph-loyalty-redeem-wrap');
        const chk = document.getElementById('ph-loyalty-redeem-chk');
        const lbl = document.getElementById('ph-loyalty-redeem-lbl');
        if (!inp || !stEl) return;
        const phone = inp.value.trim();
        const digits = phone.replace(/\D/g, '');
        if (digits.length < 8) {
            if (!silent) {
                stEl.style.display = 'block';
                stEl.style.color = '#DC2626';
                stEl.textContent = 'Saisissez un numéro valide (10 chiffres) pour consulter vos points.';
            }
            return;
        }
        const url = nodeApiUrl('/api/loyalty/' + encodeURIComponent(phone));
        if (!url) return;
        try {
            const res = await fetch(url, { cache: 'no-store' });
            const data = await res.json();
            if (!res.ok || !data || data.enabled === false) {
                loyaltyMember = null;
                loyaltyUseReward = false;
                if (wrap) wrap.style.display = 'none';
                return;
            }
            loyaltyMember = data;
            stEl.style.display = 'block';
            stEl.style.color = '#15803D';
            if (data.can_redeem) {
                stEl.textContent = 'Vous avez ' + data.points + ' pts — récompense débloquée (-' + fmtEur(data.reward_value_eur) + ') !';
                if (wrap) wrap.style.display = 'flex';
                if (lbl) lbl.textContent = 'Utiliser ' + data.reward_threshold + ' pts (-' + fmtEur(data.reward_value_eur) + ')';
            } else {
                stEl.textContent = 'Solde actuel : ' + data.points + ' pts (encore ' + data.points_missing + ' pts pour -' + fmtEur(data.reward_value_eur) + ').';
                loyaltyUseReward = false;
                if (chk) chk.checked = false;
                if (wrap) wrap.style.display = 'none';
            }
            renderCartDrawer();
        } catch (e) {}
    };

    window.phToggleLoyaltyRedeem = function (checked) {
        loyaltyUseReward = Boolean(checked && loyaltyMember && loyaltyMember.can_redeem);
        renderCartDrawer();
    };

    async function fetchPaymentConfig() {
        const url = nodeApiUrl('/api/payments/config');
        if (!url) return;
        try {
            const res = await fetch(url, { cache: 'no-store' });
            if (!res.ok) return;
            const data = await res.json();
            if (data) {
                paymentConfig = {
                    enabled: Boolean(data.enabled),
                    demo_mode: Boolean(data.demo_mode !== false),
                    publishable_key: String(data.publishable_key || '')
                };
            }
        } catch (e) {}
    }

    function loadStripeJs() {
        return new Promise(function (resolve, reject) {
            if (window.Stripe) return resolve(window.Stripe);
            const s = document.createElement('script');
            s.src = 'https://js.stripe.com/v3/';
            s.async = true;
            s.onload = function () { resolve(window.Stripe); };
            s.onerror = function () { reject(new Error('Impossible de charger Stripe.js')); };
            document.head.appendChild(s);
        });
    }

    async function refreshStripeBox() {
        const payEl = document.getElementById('ph-client-pay');
        const box = document.getElementById('ph-stripe-box');
        const demoNote = document.getElementById('ph-stripe-demo-note');
        const msg = document.getElementById('ph-stripe-msg');
        if (!payEl || !box) return;
        const isOnline = payEl.value === 'online_cb';
        box.style.display = isOnline ? 'block' : 'none';
        if (!isOnline) return;
        if (msg) msg.style.display = 'none';

        if (paymentConfig.demo_mode || !paymentConfig.publishable_key) {
            if (demoNote) demoNote.style.display = 'block';
            return;
        }
        if (demoNote) demoNote.style.display = 'none';
        const summary = computeCartSummary();
        if (!cart.length || summary.total <= 0) return;
        if (stripeElements && Math.abs(stripeMountedAmount - summary.total) < 0.01) return;

        try {
            const StripeCtor = await loadStripeJs();
            if (!stripeInstance) stripeInstance = StripeCtor(paymentConfig.publishable_key);
            const url = nodeApiUrl('/api/payments/create-intent');
            const phone = (document.getElementById('ph-client-phone') || {}).value || '';
            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    line_items: cart.map(function (i) { return { product_id: i.productId, quantity: i.qty, price: i.price }; }),
                    promo_code: appliedPromo ? appliedPromo.code : '',
                    loyalty_phone: phone,
                    loyalty_redeem: loyaltyUseReward
                })
            });
            const data = await res.json();
            if (!res.ok || !data.client_secret) {
                if (data && data.demo_mode) {
                    paymentConfig.demo_mode = true;
                    if (demoNote) demoNote.style.display = 'block';
                    return;
                }
                throw new Error((data && data.error) || 'Erreur initialisation Stripe');
            }
            stripeIntentId = data.payment_intent_id || '';
            stripeMountedAmount = summary.total;
            stripeElements = stripeInstance.elements({
                clientSecret: data.client_secret,
                locale: 'fr'
            });
            const expHost = document.getElementById('ph-stripe-express-el');
            const payHost = document.getElementById('ph-stripe-payment-el');
            if (expHost) {
                expHost.innerHTML = '';
                try {
                    const expEl = stripeElements.create('expressCheckout');
                    expEl.mount(expHost);
                } catch (e) {}
            }
            if (payHost) {
                payHost.innerHTML = '';
                const pEl = stripeElements.create('payment');
                pEl.mount(payHost);
            }
        } catch (err) {
            if (msg) {
                msg.style.display = 'block';
                msg.textContent = err.message || 'Erreur Stripe';
            }
        }
    }

    window.phOnPaymentMethodChange = function () {
        refreshStripeBox();
    };

    window.phOpenCartDrawer = function () {
        fetchServiceSlots();
        evaluateAutoPromosSilently();
        renderCartDrawer();
        applyServiceStateUI();
        if (cartDrawer) {
            cartDrawer.classList.add('open');
            cartDrawer.setAttribute('aria-hidden', 'false');
        }
    };
    window.phCloseCartDrawer = function () {
        if (cartDrawer) {
            cartDrawer.classList.remove('open');
            cartDrawer.setAttribute('aria-hidden', 'true');
        }
    };
    if (document.getElementById('ph-cart-close')) {
        document.getElementById('ph-cart-close').addEventListener('click', window.phCloseCartDrawer);
    }
    if (cartDrawer) {
        cartDrawer.addEventListener('click', function (e) {
            if (e.target === cartDrawer) window.phCloseCartDrawer();
        });
    }

    window.phSubmitStorefrontOrder = async function () {
        const errEl = document.getElementById('ph-cart-error');
        const nameGrp = document.getElementById('ph-grp-client-name');
        const nameInp = document.getElementById('ph-client-name');
        const btn = document.getElementById('ph-cart-submit-btn');

        function showCartErr(msg) {
            if (!errEl) return;
            errEl.textContent = msg;
            errEl.style.display = 'block';
            try { errEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
        }

        if (errEl) errEl.style.display = 'none';
        if (nameGrp) nameGrp.classList.remove('ph-field-error');

        if (serviceState.orders_paused) {
            showCartErr(serviceState.pause_message || 'Les commandes en ligne sont actuellement fermées.');
            return;
        }
        if (!cart.length) {
            showCartErr('Votre panier est vide.');
            return;
        }
        if (selectedSlotMode === 'slot' && !selectedSlot) {
            showCartErr('Merci de sélectionner un créneau horaire disponible.');
            return;
        }
        const cname = nameInp ? nameInp.value.trim() : '';
        if (!cname) {
            if (nameGrp) {
                nameGrp.classList.add('ph-field-error');
                try { nameGrp.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) {}
            }
            if (nameInp) { try { nameInp.focus(); } catch (e) {} }
            showCartErr('Merci d\'indiquer votre prénom pour préparer et appeler votre ticket.');
            return;
        }

        const phoneEl = document.getElementById('ph-client-phone');
        const emailEl = document.getElementById('ph-client-email');
        const payEl = document.getElementById('ph-client-pay');
        const noteEl = document.getElementById('ph-client-note');
        const phone = phoneEl ? phoneEl.value.trim() : '';
        const rawEmail = emailEl ? emailEl.value.trim() : '';
        const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail) ? rawEmail : 'client@pizzahub.local';
        const pay = (payEl && payEl.value) ? payEl.value : 'cod';
        const gNote = noteEl ? noteEl.value.trim() : '';
        const pricing = computeCartSummary();

        let safeAjaxUrl = AJAX_URL || '/wp-admin/admin-ajax.php';
        if (window.location.protocol === 'https:' && safeAjaxUrl.indexOf('http://') === 0) {
            safeAjaxUrl = safeAjaxUrl.replace(/^http:\/\//i, 'https://');
        }

        if (btn) {
            btn.disabled = true;
            btn.innerHTML = '<span>Validation en cours...</span>';
        }

        try {
            let confirmedPiId = '';
            if (pay === 'online_cb' && !paymentConfig.demo_mode && stripeInstance && stripeElements) {
                if (btn) btn.innerHTML = '<span>Paiement sécurisé Stripe...</span>';
                const conf = await stripeInstance.confirmPayment({
                    elements: stripeElements,
                    redirect: 'if_required'
                });
                if (conf.error) {
                    throw new Error(conf.error.message || 'Paiement refusé par Stripe.');
                }
                confirmedPiId = (conf.paymentIntent && conf.paymentIntent.id) || stripeIntentId || '';
            }

            if (btn) btn.innerHTML = '<span>Transmission en cuisine...</span>';

            const feeLines = [];
            if (pricing.bundleDiscount > 0) {
                feeLines.push({ name: pricing.bundleLabel || 'Remise Formule', total: (-pricing.bundleDiscount).toFixed(2) });
            }
            if (pricing.promoDiscount > 0) {
                feeLines.push({ name: pricing.promoLabel || 'Remise Promo', total: (-pricing.promoDiscount).toFixed(2) });
            }
            if (pricing.loyaltyDiscount > 0) {
                feeLines.push({ name: pricing.loyaltyLabel || 'Récompense Fidélité', total: (-pricing.loyaltyDiscount).toFixed(2) });
            }

            const noteParts = [gNote || 'Commande effectuée sur le site vitrine'];
            if (pricing.freeItemReward) noteParts.push('OFFERT: ' + pricing.freeItemReward);

            const payload = {
                source: 'web',
                tenant_id: TENANT_ID,
                payment_method: pay === 'cod' ? 'cod' : (confirmedPiId ? 'stripe' : 'online_cb'),
                payment_method_title: pay === 'cod'
                    ? 'Site Web (Règlement comptoir)'
                    : (confirmedPiId ? 'Site Web (Stripe CB)' : 'Site Web (CB Démo)'),
                set_paid: Boolean(confirmedPiId),
                status: 'processing',
                customer_note: noteParts.join(' • '),
                scheduled_slot: selectedSlotMode === 'slot' ? selectedSlot : 'ASAP',
                promo_code: appliedPromo ? (appliedPromo.code || '') : '',
                loyalty_phone: phone,
                loyalty_redeem: Boolean(loyaltyUseReward && loyaltyMember && loyaltyMember.can_redeem),
                stripe_payment_intent_id: confirmedPiId,
                billing: { first_name: cname, last_name: '[' + cartServiceType + ']', phone: phone, email: email },
                line_items: cart.map(function (i) {
                    const lineTotal = (Number(i.price || 0) * (Number(i.qty) || 1)).toFixed(2);
                    const meta = [];
                    if (i.skip_oven) meta.push({ key: '_skip_oven', value: '1' });
                    if (i.menuTierLabel) meta.push({ key: 'Menu', value: i.menuTierLabel });
                    if (i.size) meta.push({ key: 'Format', value: i.size });
                    if (i.crust) meta.push({ key: 'Pâte', value: i.crust });
                    if (i.base) meta.push({ key: 'Base', value: i.base });
                    if (i.cooking) meta.push({ key: 'Cuisson', value: i.cooking });
                    if (i.menuSide) meta.push({ key: 'Accompagnement', value: i.menuSide });
                    if (i.menuDrink) meta.push({ key: 'Boisson', value: i.menuDrink });
                    const saucesStr = (i.includedSauces && i.includedSauces.length) ? i.includedSauces.join(', ') : (i.includedSauce || '');
                    if (saucesStr) meta.push({ key: 'Sauces incluses', value: saucesStr });
                    if (i.flavor) meta.push({ key: 'Parfum', value: i.flavor });
                    if (i.chantilly) meta.push({ key: 'Chantilly', value: i.chantilly });
                    if (i.removals && i.removals.length) meta.push({ key: 'Retraits', value: i.removals.join(', ') });
                    if (i.extras && i.extras.length) meta.push({ key: 'Extras', value: i.extras.join(', ') });
                    if (i.note) meta.push({ key: 'Note', value: i.note });
                    if (i.bundleName) meta.push({ key: 'Formule', value: i.bundleName });

                    return {
                        product_id: parseInt(i.productId || i.id, 10) || 0,
                        name: i.menuTierLabel ? (i.name + ' (' + i.menuTierLabel + ')') : i.name,
                        quantity: Math.max(1, parseInt(i.qty, 10) || 1),
                        price: i.price,
                        subtotal: lineTotal,
                        total: lineTotal,
                        skip_oven: Boolean(i.skip_oven),
                        menu_tier: i.menuTierLabel || '',
                        menu_side: i.menuSide || '',
                        menu_drink: i.menuDrink || '',
                        size: i.size || '',
                        crust: i.crust || '',
                        base: i.base || '',
                        cooking: i.cooking || '',
                        included_sauce: saucesStr,
                        removals: Array.isArray(i.removals) ? i.removals : [],
                        extras: Array.isArray(i.extras) ? i.extras : [],
                        note: i.note || '',
                        bundle_name: i.bundleName || i.menuTierLabel || '',
                        meta_data: meta
                    };
                })
            };

            if (feeLines.length > 0) {
                payload.fee_lines = feeLines;
            }

            const body = new URLSearchParams({
                action: 'pizza_hub_storefront_submit_order',
                nonce: CFG.ajaxNonce || '',
                tenant_id: TENANT_ID,
                payload: JSON.stringify(payload)
            });
            const res = await fetch(safeAjaxUrl, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: body
            });
            const rawText = await res.text();
            let json = null;
            try { json = JSON.parse(rawText); } catch (pe) {
                throw new Error('Réponse invalide du serveur (HTTP ' + res.status + '). Vérifiez la connexion Cloud dans Pizza Hub OS.');
            }
            if (!res.ok || !json || !json.success || !json.data || !json.data.id) {
                throw new Error((json && json.data && json.data.message) || ('Erreur lors de la création du ticket (HTTP ' + res.status + ')'));
            }
            const order = json.data;
            if (window.PHMerchandising && cart.length) {
                const firstLbl = cart[0].menuTierLabel ? (cart[0].name + ' (' + cart[0].menuTierLabel + ')') : cart[0].name;
                const extraCnt = cart.reduce(function (acc, it) { return acc + (Number(it.qty) || 1); }, 0) - 1;
                window.PHMerchandising.saveLastOrder(TENANT_ID, {
                    order_id: order.id,
                    total: pricing.total,
                    summary: extraCnt > 0 ? (firstLbl + ' + ' + extraCnt + ' autre(s)') : firstLbl,
                    items: JSON.parse(JSON.stringify(cart))
                });
            }
            cart = [];
            appliedPromo = null;
            loyaltyUseReward = false;
            stripeElements = null;
            stripeIntentId = '';
            saveCart();
            document.getElementById('ph-cart-items-list').innerHTML = '';
            document.getElementById('ph-cart-upsell').style.display = 'none';
            document.getElementById('ph-cart-checkout-fields').style.display = 'none';
            document.getElementById('ph-cart-foot').style.display = 'none';
            document.getElementById('ph-cart-order-num').textContent = '#' + order.id;
            const loyEl = document.getElementById('ph-cart-loyalty-earned');
            if (loyEl) {
                if (order.loyalty && order.loyalty.earned_points > 0) {
                    loyEl.style.display = 'block';
                    loyEl.textContent = '+' + order.loyalty.earned_points + ' pts fidélité ajoutés (solde : ' + order.loyalty.points + ' pts)';
                } else {
                    loyEl.style.display = 'none';
                }
            }
            const trackHref = TRACK_URL + (TRACK_URL.includes('?') ? '&' : '?') + 'order=' + encodeURIComponent(order.id);
            try { localStorage.setItem('ph_last_tracked_order_' + TENANT_ID, String(order.id)); localStorage.setItem('ph_last_tracked_order', String(order.id)); } catch (e) {}
            document.getElementById('ph-cart-track-link').href = trackHref;
            document.getElementById('ph-cart-success').style.display = 'block';
            setTimeout(function () { window.location.href = trackHref; }, 900);
        } catch (err) {
            showCartErr('Erreur : ' + ((err && err.message) || 'Impossible de contacter le serveur cuisine.'));
        } finally {
            if (btn) {
                btn.disabled = false;
                btn.innerHTML = '<span>Valider ma commande</span><span id="ph-cart-final-total">' + fmtEur(computeCartSummary().total) + '</span>';
            }
        }
    };

    /* ===================================================================
       FILTRES CATÉGORIES & RECHERCHE PARTAGÉS POUR TOUS LES THÈMES
       =================================================================== */
    let activeCategorySlug = 'all';
    let activeSearchQuery = '';

    function applyProductFilters() {
        document.querySelectorAll('#ph-product-grid .ph-card, .ph-filterable-grid .ph-card').forEach(function (card) {
            const catMatch = (activeCategorySlug === 'all' || card.dataset.phCategory === activeCategorySlug);
            const txt = (card.dataset.phName || card.textContent || '').toLowerCase();
            const qMatch = (!activeSearchQuery || txt.includes(activeSearchQuery));
            card.style.display = (catMatch && qMatch) ? '' : 'none';
        });
        document.querySelectorAll('.ph-numbered-section').forEach(function (sec) {
            const secCat = sec.getAttribute('data-sec-cat');
            if (activeCategorySlug !== 'all' && secCat && secCat !== activeCategorySlug) {
                sec.style.display = 'none';
            } else {
                sec.style.display = '';
            }
        });
    }

    window.phFilterCategory = function (slug) {
        activeCategorySlug = slug || 'all';
        document.querySelectorAll('#ph-category-pills .ph-pill-btn, .js-ph-cat-btn').forEach(function (b) {
            b.classList.toggle('active', b.dataset.filter === activeCategorySlug);
        });
        applyProductFilters();
    };

    window.phSearchProducts = function (query) {
        activeSearchQuery = String(query || '').trim().toLowerCase();
        applyProductFilters();
    };

    function bindFilterControls() {
        document.querySelectorAll('#ph-category-pills .ph-pill-btn, .js-ph-cat-btn').forEach(function (btn) {
            btn.addEventListener('click', function () {
                window.phFilterCategory(btn.dataset.filter);
            });
        });
        document.querySelectorAll('.js-ph-search-input').forEach(function (inp) {
            inp.addEventListener('input', function () {
                window.phSearchProducts(inp.value);
            });
        });
    }

    /* ===================================================================
       RÉACTIVITÉ MODE 86 EN DIRECT (« VICTIME DE SON SUCCÈS »)
       =================================================================== */
    function applyLiveStockUpdate(stockMap) {
        if (!stockMap || typeof stockMap !== 'object') return;
        Object.keys(stockMap).forEach(function (pid) {
            const status = stockMap[pid];
            const isOos = (status === 'outofstock');
            const p = findProduct(pid);
            if (p) p.stock_status = status;

            document.querySelectorAll('[data-ph-id="' + pid + '"]').forEach(function (card) {
                card.classList.toggle('is-outofstock', isOos);
                const media = card.querySelector('.fu-card-media, .da-card-media, .ea-prod-media, .ph-card-media, .da-sig-media');
                let ribbon = card.querySelector('.ph-86-live-ribbon');
                if (isOos) {
                    if (media && !ribbon) {
                        ribbon = document.createElement('span');
                        ribbon.className = 'ph-86-live-ribbon';
                        ribbon.textContent = 'Victime de son succès';
                        media.style.position = 'relative';
                        media.appendChild(ribbon);
                    }
                    card.querySelectorAll('button').forEach(function (b) {
                        b.disabled = true;
                        b.textContent = 'Épuisé';
                    });
                } else if (ribbon) {
                    ribbon.remove();
                    card.querySelectorAll('button').forEach(function (b) {
                        b.disabled = false;
                    });
                }
            });
        });
    }

    async function pollLiveStock86() {
        if (!STOCK_URL || document.hidden) return;
        try {
            const res = await fetch(STOCK_URL, { cache: 'no-store' });
            if (!res.ok) return;
            const json = await res.json();
            if (json && json.stock) applyLiveStockUpdate(json.stock);
        } catch (e) {}
    }

    /* ===================================================================
       INITIALISATION
       =================================================================== */
    function mountStorefrontReorderBanner() {
        // LOT 3.1 : désactivé par défaut (webEnableQuickReorder=false) pour zéro spam sur la vitrine
        if (!window.PH_MODULAR_CONFIG || !window.PH_MODULAR_CONFIG.modules || window.PH_MODULAR_CONFIG.modules.webEnableQuickReorder !== true) {
            return;
        }
        return;
    }

    async function syncMerchandisingStats() {
        const url = nodeApiUrl('/api/merchandising/stats');
        if (!url || !window.PHMerchandising) return;
        try {
            const res = await fetch(url);
            if (!res.ok) return;
            const data = await res.json();
            const counts = (data && data.counts) ? data.counts : {};
            catalog.forEach(function (p) {
                p.sales_count = Number(counts[String(p.id)] || 0);
            });
        } catch (e) {}
    }

    /* ===================================================================
       STARTUP FOOD-TECH 2026 : SÉLECTEURS INLINE, RECHERCHE LIVE & 3D TILT
       =================================================================== */
    const inlineCardState = {};
    const likedProdIds = new Set();
    let activeDietaryTag = 'all';

    function getInlineStateForCard(pid) {
        if (!inlineCardState[pid]) {
            const firstCard = document.querySelector('.prod-card[data-ph-id="' + pid + '"]');
            inlineCardState[pid] = {
                tier: firstCard ? (parseInt(firstCard.getAttribute('data-inline-tier') || '0', 10) || 0) : 0,
                base: firstCard ? (firstCard.getAttribute('data-inline-base') || 'Tomate') : 'Tomate'
            };
        }
        return inlineCardState[pid];
    }

    function syncInlineCardsDOM(pid) {
        const st = getInlineStateForCard(pid);
        document.querySelectorAll('.prod-card[data-ph-id="' + pid + '"]').forEach(function (card) {
            card.setAttribute('data-inline-tier', String(st.tier));
            card.setAttribute('data-inline-base', st.base);

            const baseP = parseFloat(card.getAttribute('data-base-price') || '0') || 0;
            const extraP = parseFloat(card.getAttribute('data-extra-price') || '0') || 0;
            const liveP = baseP + (st.tier === 1 ? extraP : 0);

            card.querySelectorAll('.seg-opt[data-role="tier"]').forEach(function (btn) {
                btn.classList.toggle('is-selected', parseInt(btn.getAttribute('data-val') || '0', 10) === st.tier);
            });
            card.querySelectorAll('.seg-opt[data-role="base"]').forEach(function (btn) {
                btn.classList.toggle('is-selected', btn.getAttribute('data-val') === st.base);
            });

            const priceEl = card.querySelector('[data-price-id="' + pid + '"]');
            if (priceEl) {
                priceEl.textContent = fmtEur(liveP);
                priceEl.classList.remove('is-popping');
                void priceEl.offsetWidth;
                priceEl.classList.add('is-popping');
                setTimeout(function () { priceEl.classList.remove('is-popping'); }, 180);
            }
        });
    }

    window.phSetInlineCardTier = function (pid, tier) {
        const st = getInlineStateForCard(pid);
        st.tier = Number(tier) === 1 ? 1 : 0;
        syncInlineCardsDOM(pid);
    };

    window.phSetInlineCardBase = function (pid, base) {
        const st = getInlineStateForCard(pid);
        st.base = base === 'Crème' ? 'Crème' : 'Tomate';
        syncInlineCardsDOM(pid);
    };

    window.phToggleCardLike = function (pid) {
        const key = Number(pid);
        if (likedProdIds.has(key)) likedProdIds.delete(key);
        else likedProdIds.add(key);
        document.querySelectorAll('.prod-card[data-ph-id="' + key + '"] .prod-fav-btn').forEach(function (b) {
            b.classList.toggle('is-liked', likedProdIds.has(key));
        });
    };

    window.phOpenCardDetail = function (pid, triggerEl) {
        const st = getInlineStateForCard(pid);
        window.phOpenProductAction(pid, triggerEl);
        if (!wiz) return;
        if (wiz.kind === 'main') {
            if (wiz.dishType === 'pizza') {
                wiz.sizeId = st.tier === 1 ? '36cm' : '31cm';
                wiz.baseId = st.base === 'Crème' ? 'creme' : 'tomate';
                renderWizardStep('next');
            } else if (wiz.dishType === 'burger' && st.tier === 1) {
                wiz.isMenu = true;
                wiz.stepIdx = 1;
                renderWizardStep('next');
            }
        }
    };

    window.phQuickAddFromCard = function (btnEl, pid) {
        const prod = findProduct(pid);
        if (!prod || prod.stock_status === 'outofstock') return;

        const card = btnEl ? btnEl.closest('.prod-card') : document.querySelector('.prod-card[data-ph-id="' + pid + '"]');
        const kind = card ? (card.getAttribute('data-inline-kind') || 'fixed') : 'fixed';
        const extraP = card ? (parseFloat(card.getAttribute('data-extra-price') || '0') || 0) : 0;
        const optA = card ? (card.getAttribute('data-opt-a') || '') : '';
        const optB = card ? (card.getAttribute('data-opt-b') || '') : '';
        const st = getInlineStateForCard(pid);

        // Les formules multi-choix ou un Burger passé en mode "Menu" ouvrent le configurateur de boisson/accompagnement
        if (prod.action === 'formula' || prod.action === 'side' || (kind === 'burger' && st.tier === 1)) {
            window.phOpenCardDetail(pid, btnEl);
            return;
        }

        let unitPrice = Number(prod.price || 0);
        let sizeLabel = '';
        let crustLabel = '';
        let baseLabel = '';
        let cookingLabel = '';
        let uidKey = 'inline_' + prod.id + '_' + st.tier + '_' + st.base;

        if (kind === 'pizza') {
            if (st.tier === 1) unitPrice = Number((unitPrice + extraP).toFixed(2));
            sizeLabel = st.tier === 1 ? 'L - 36cm' : 'M - 31cm';
            crustLabel = 'Napolitaine 48h';
            baseLabel = st.base === 'Crème' ? 'Crème fraîche' : 'Tomate';
        } else if (kind === 'burger') {
            cookingLabel = prod.has_beef ? 'À point' : '';
            uidKey = 'inline_burger_seul_' + prod.id;
        } else if (kind === 'portion') {
            if (st.tier === 1) unitPrice = Number((unitPrice + extraP).toFixed(2));
            sizeLabel = st.tier === 1 ? optB : optA;
            uidKey = 'inline_portion_' + prod.id + '_' + st.tier;
        } else {
            uidKey = 'direct_' + prod.id;
        }

        const existing = cart.find(function (x) { return x.uid === uidKey && !x.bundleId; });
        if (existing) {
            existing.qty += 1;
        } else {
            cart.push({
                uid: uidKey,
                productId: prod.id,
                name: prod.name,
                filterGroup: prod.filter_group,
                image: prod.image,
                unitBasePrice: unitPrice,
                price: unitPrice,
                qty: 1,
                skip_oven: Boolean(prod.skip_oven),
                menuTierLabel: '',
                menuSide: '',
                menuDrink: '',
                size: sizeLabel,
                crust: crustLabel,
                base: baseLabel,
                cooking: cookingLabel,
                flavor: '',
                chantilly: '',
                includedSauce: '',
                includedSauces: [],
                removals: [],
                extras: [],
                note: ''
            });
        }

        saveCart();
        if (btnEl && btnEl.classList.contains('add-circle-btn')) {
            const orig = btnEl.innerHTML;
            btnEl.classList.add('is-added');
            btnEl.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>';
            setTimeout(function () {
                btnEl.classList.remove('is-added');
                btnEl.innerHTML = orig;
            }, 650);
        }
        window.phTriggerFlyToCart(btnEl, prod.image);
        showToast(prod.name + ' ajouté au panier', prod.image, false);
    };

    window.phSetHeaderOrderMode = function (mode) {
        document.querySelectorAll('.mode-btn').forEach(function (b) {
            b.classList.toggle('is-active', b.getAttribute('data-mode') === mode);
        });
        window.phSetCartService(mode);
    };

    let activeCategoryTab = '';

    window.phSelectCatTab = function (slug, shouldScroll) {
        activeCategoryTab = slug || 'all';
        document.querySelectorAll('.cat-tab, .carte-tab-btn').forEach(function (b) {
            b.classList.toggle('is-active', b.getAttribute('data-cat') === activeCategoryTab);
        });

        applyModernCatalogFilters(false);

        if (shouldScroll) {
            const target = document.getElementById('carte-section') || document.getElementById('catalog-container');
            if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    };

    function applyModernCatalogFilters(animateTabSwitch) {
        const q = activeSearchQuery;
        const isFiltered = Boolean(q || activeDietaryTag !== 'all');
        let visibleCount = 0;

        document.querySelectorAll('.cat-section').forEach(function (sec) {
            const isDishCat = sec.getAttribute('data-dish-cat') === '1';
            const secSlug = sec.getAttribute('data-cat-section') || '';

            if (!isFiltered && isDishCat && activeCategoryTab && activeCategoryTab !== 'all' && secSlug !== activeCategoryTab) {
                sec.classList.add('is-tab-hidden');
                sec.classList.remove('is-tab-entering');
                return;
            }

            sec.classList.remove('is-tab-hidden');
            if (animateTabSwitch && isDishCat) {
                sec.classList.remove('is-tab-entering');
                void sec.offsetWidth;
                sec.classList.add('is-tab-entering');
            }

            let secVisible = 0;
            sec.querySelectorAll('.ph-card').forEach(function (card) {
                const txt = (card.getAttribute('data-ph-name') || card.textContent || '').toLowerCase();
                const isPop = card.getAttribute('data-ph-popular') === '1';
                const isVeg = card.getAttribute('data-ph-veggie') === '1';

                let ok = true;
                if (activeDietaryTag === 'bestseller' && !isPop) ok = false;
                if (activeDietaryTag === 'veggie' && !isVeg) ok = false;
                if (q && !txt.includes(q)) ok = false;

                card.style.display = ok ? '' : 'none';
                if (ok) secVisible++;
            });

            sec.style.display = secVisible > 0 ? '' : 'none';
            visibleCount += secVisible;
        });

        const emptyEl = document.getElementById('ph-empty-search');
        if (emptyEl) {
            emptyEl.classList.toggle('is-visible', visibleCount === 0 && document.querySelectorAll('.cat-section').length > 0);
        }
        if (window.PHCinemaMotion && typeof window.PHCinemaMotion.forceRevealVisible === 'function') {
            window.PHCinemaMotion.forceRevealVisible();
        }
    }

    window.phSetDietaryTag = function (tag, btnEl) {
        activeDietaryTag = tag || 'all';
        document.querySelectorAll('.diet-chip').forEach(function (c) { c.classList.remove('is-active'); });
        if (btnEl) btnEl.classList.add('is-active');
        applyModernCatalogFilters();
    };

    window.phResetCatalogFilters = function () {
        activeSearchQuery = '';
        activeDietaryTag = 'all';
        const inp = document.getElementById('ph-search-input');
        const clr = document.getElementById('ph-search-clear');
        if (inp) inp.value = '';
        if (clr) clr.classList.remove('is-visible');
        document.querySelectorAll('.diet-chip').forEach(function (c) {
            c.classList.toggle('is-active', c.getAttribute('data-tag') === 'all');
        });
        applyModernCatalogFilters();
    };

    function bindModernStorefrontEnhancements() {
        const catContainer = document.getElementById('catalog-container');
        if (catContainer) {
            activeCategoryTab = catContainer.getAttribute('data-default-cat') || '';
        }

        const inp = document.getElementById('ph-search-input');
        const clr = document.getElementById('ph-search-clear');
        if (inp) {
            inp.addEventListener('input', function () {
                activeSearchQuery = String(inp.value || '').trim().toLowerCase();
                if (clr) clr.classList.toggle('is-visible', activeSearchQuery.length > 0);
                applyModernCatalogFilters(false);
            });
        }
        if (clr && inp) {
            clr.addEventListener('click', function () {
                inp.value = '';
                activeSearchQuery = '';
                clr.classList.remove('is-visible');
                applyModernCatalogFilters(false);
                inp.focus();
            });
        }
    }

    function boot() {
        loadCart();
        updateCartBadge();
        renderPersistentCartSidebar();
        bindFilterControls();
        bindModernStorefrontEnhancements();
        applyServiceStateUI();
        fetchServiceSlots();
        fetchPaymentConfig();
        syncMerchandisingStats();
        mountStorefrontReorderBanner();
        setInterval(pollLiveStock86, 25000);
        setInterval(fetchServiceSlots, 30000);
        document.addEventListener('visibilitychange', function () {
            if (!document.hidden) {
                pollLiveStock86();
                fetchServiceSlots();
            }
        });
        document.addEventListener('click', function (e) {
            const qtyBtn = e.target.closest('[data-ph-qty-uid]');
            if (qtyBtn && typeof window.phChangeQty === 'function') {
                window.phChangeQty(qtyBtn.getAttribute('data-ph-qty-uid'), Number(qtyBtn.getAttribute('data-ph-qty-delta')) || 0);
                return;
            }
            const rmBtn = e.target.closest('[data-ph-remove-uid]');
            if (rmBtn && typeof window.phRemoveCartItem === 'function') {
                window.phRemoveCartItem(rmBtn.getAttribute('data-ph-remove-uid'));
                return;
            }
            const sideBtn = e.target.closest('[data-ph-side-id]');
            if (sideBtn && typeof window.phWizPickMenuSide === 'function') {
                window.phWizPickMenuSide(
                    Number(sideBtn.getAttribute('data-ph-side-id')) || 0,
                    sideBtn.getAttribute('data-ph-side-name') || '',
                    Number(sideBtn.getAttribute('data-ph-side-extra')) || 0
                );
            }
        });
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape') {
                closeWizard();
                window.phCloseCartDrawer();
            }
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', boot);
    } else {
        boot();
    }
})();
