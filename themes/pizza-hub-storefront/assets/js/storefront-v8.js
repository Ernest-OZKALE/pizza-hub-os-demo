/**
 * Pizza Hub Storefront v8.0.0 — Accélérateurs de Conversion & Ergonomie
 * - AutoAnimate léger sur panier & grille produits
 * - Compteur inline [ - 1 + ] & pastille « Déjà au panier » sur chaque carte
 * - Filtres rapides « L'Envie du Moment » (Quick Mood)
 * - Jauge de progression livraison offerte dans le tiroir panier
 * - Mini-ticket récapitulatif en direct dans la modale « Compose ton plat »
 * - Badge « Commande en cours » dans le header si suivi actif en localStorage
 * - Menu mobile plein écran
 */
import autoAnimate from 'https://cdn.jsdelivr.net/npm/@formkit/auto-animate@0.8.2/+esm';

const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const CART_KEY = (window.PH_ENGINE_CONFIG && window.PH_ENGINE_CONFIG.cartKey) || 'pizza_hub_sf_cart_v4';
const FREE_DELIVERY_THRESHOLD = Number(window.PH_V8_FREE_THRESHOLD ?? 25) || 25;

function readCartSafe() {
    try {
        const parsed = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
        return [];
    }
}

function fmtEur(n) {
    return Number(n || 0).toFixed(2).replace('.', ',') + ' €';
}

/* 1. Sync badges « Déjà au panier », steppers [ - 1 + ], barre sticky & jauge livraison */
function syncV8CartUI() {
    const cart = readCartSafe();
    const qtyByProd = new Map();
    let totalQty = 0;
    let subtotal = 0;

    cart.forEach((item) => {
        const q = Math.max(1, Number(item.qty || 1));
        const pid = Number(item.productId || 0);
        totalQty += q;
        subtotal += Number(item.price || 0) * q;
        if (pid > 0) qtyByProd.set(pid, (qtyByProd.get(pid) || 0) + q);
    });

    // Cartes produits : badge quantité + switch + AJOUTER <-> [ - 1 + ]
    document.querySelectorAll('.prod-card[data-ph-id]').forEach((card) => {
        const pid = Number(card.getAttribute('data-ph-id') || 0);
        const q = qtyByProd.get(pid) || 0;
        const badge = card.querySelector('.v8-in-cart-badge');
        const addBtn = card.querySelector('.v8-card-add-btn');
        const stepper = card.querySelector('.v8-card-stepper');
        const qtyEl = card.querySelector('.v8-step-qty');

        if (badge) {
            badge.textContent = `${q} au panier`;
            badge.classList.toggle('has-qty', q > 0);
        }
        if (addBtn && stepper) {
            const isComplex = card.getAttribute('data-ph-complex') === '1';
            if (!isComplex && q > 0) {
                addBtn.classList.add('is-hidden');
                stepper.classList.add('is-active');
                if (qtyEl) qtyEl.textContent = String(q);
            } else {
                addBtn.classList.remove('is-hidden');
                stepper.classList.remove('is-active');
            }
        }
    });

    // Barre sticky bas d'écran
    const bar = document.getElementById('v8-sticky-cart-bar');
    if (bar) {
        bar.classList.toggle('has-items', totalQty > 0);
        const qLbl = bar.querySelector('.v8-sticky-cart-qty');
        if (qLbl) qLbl.textContent = `${totalQty} ${totalQty > 1 ? 'articles' : 'article'}`;
    }

    // Jauge livraison offerte dans le tiroir panier
    const gauge = document.getElementById('v8-delivery-gauge');
    if (gauge && FREE_DELIVERY_THRESHOLD > 0) {
        const fill = gauge.querySelector('.v8-delivery-gauge-fill');
        const txt = gauge.querySelector('.v8-delivery-gauge-text');
        const remaining = Math.max(0, FREE_DELIVERY_THRESHOLD - subtotal);
        const pct = Math.min(100, Math.round((subtotal / FREE_DELIVERY_THRESHOLD) * 100));
        if (fill) fill.style.width = `${pct}%`;
        gauge.classList.toggle('is-unlocked', remaining <= 0 && totalQty > 0);
        if (txt) {
            if (remaining <= 0 && totalQty > 0) {
                txt.textContent = 'Bravo ! Livraison offerte débloquée';
            } else {
                txt.textContent = `Plus que ${fmtEur(remaining)} pour la livraison offerte !`;
            }
        }
    }
}

/* Actions stepper inline directement sur les cartes produits */
window.phV8CardDelta = function (pid, delta) {
    const cart = readCartSafe();
    const idx = cart.findIndex((i) => Number(i.productId) === Number(pid) && !i.bundleId);
    if (idx === -1) return;
    if (typeof window.phUpdateCartQty === 'function') {
        window.phUpdateCartQty(cart[idx].uid, delta);
        setTimeout(syncV8CartUI, 40);
        return;
    }
    cart[idx].qty = (Number(cart[idx].qty) || 1) + delta;
    if (cart[idx].qty <= 0) cart.splice(idx, 1);
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
    syncV8CartUI();
};

/* 2. Filtres rapides « L'Envie du Moment » (Quick Mood) */
let activeMood = 'all';
window.phV8SetMood = function (mood, btnEl) {
    activeMood = mood || 'all';
    document.querySelectorAll('.v8-mood-chip').forEach((b) => b.classList.toggle('is-active', b === btnEl));

    let visibleTotal = 0;
    document.querySelectorAll('.cat-section').forEach((sec) => {
        if (sec.classList.contains('is-tab-hidden')) return;
        let secVis = 0;
        sec.querySelectorAll('.ph-card').forEach((card) => {
            const moods = (card.getAttribute('data-ph-moods') || '').split(',');
            const ok = activeMood === 'all' || moods.includes(activeMood);
            card.style.display = ok ? '' : 'none';
            if (ok) secVis++;
        });
        sec.style.display = secVis > 0 ? '' : 'none';
        visibleTotal += secVis;
    });

    const empty = document.getElementById('ph-empty-search');
    if (empty) empty.classList.toggle('is-visible', visibleTotal === 0);
};

/* 3. Saut fluide catégorie depuis les tuiles visuelles sous le Hero */
window.phV8JumpCategory = function (slug) {
    if (typeof window.phSelectCatTab === 'function') {
        window.phSelectCatTab(slug, true);
    } else {
        const el = document.getElementById('cat-' + slug) || document.getElementById('carte-section');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
};

/* 4. Mini-ticket récapitulatif en direct dans la modale « Compose ton plat » */
function syncWizardLiveTicket() {
    const ticket = document.getElementById('v8-live-ticket');
    const content = document.getElementById('ph-wiz-content');
    if (!ticket || !content) return;

    const title = document.getElementById('ph-wiz-title')?.textContent || 'Votre plat';
    const thumb = document.getElementById('ph-wiz-thumb')?.getAttribute('src') || '';
    const livePrice = document.getElementById('ph-wiz-live-price')?.textContent || '0,00 €';

    const tName = ticket.querySelector('#v8-ticket-name');
    const tThumb = ticket.querySelector('#v8-ticket-thumb');
    const tPrice = ticket.querySelector('#v8-ticket-total');
    const tLines = ticket.querySelector('#v8-ticket-lines');

    if (tName) tName.textContent = title;
    if (tThumb && thumb) {
        tThumb.src = thumb;
        tThumb.style.display = 'block';
    }
    if (tPrice) tPrice.textContent = livePrice;

    if (tLines) {
        const selected = [];
        content.querySelectorAll('.ph-opt-btn.selected, .ph-mode-card.selected, .ph-visual-card.selected').forEach((el) => {
            const label = (el.textContent || '').replace(/\s+/g, ' ').trim();
            if (label) selected.push(label.slice(0, 48));
        });
        content.querySelectorAll('.ph-extra-stepper-row.has-qty').forEach((row) => {
            const label = (row.textContent || '').replace(/\s+/g, ' ').trim();
            if (label) selected.push(label.slice(0, 48));
        });

        tLines.innerHTML = '';
        if (!selected.length) {
            const li = document.createElement('li');
            li.textContent = 'Recette standard sélectionnée';
            tLines.appendChild(li);
        } else {
            selected.slice(0, 8).forEach((line) => {
                const li = document.createElement('li');
                li.textContent = '• ' + line;
                tLines.appendChild(li);
            });
        }
    }
}

/* 5. Badge « Suivre ma commande » dans le header si commande récente en localStorage */
function checkActiveOrderBadge() {
    const pill = document.getElementById('v8-active-order-pill');
    if (!pill) return;
    try {
        const keys = Object.keys(localStorage).filter((k) => k.startsWith('ph_last_order_v1_'));
        for (const k of keys) {
            const data = JSON.parse(localStorage.getItem(k) || 'null');
            if (data && data.order_id && data.saved_at) {
                const ageMs = Date.now() - Date.parse(data.saved_at);
                if (ageMs >= 0 && ageMs < 3 * 3600 * 1000) {
                    const numEl = pill.querySelector('.v8-order-num');
                    if (numEl) numEl.textContent = '#' + String(data.order_id);
                    pill.classList.add('is-visible');
                    return;
                }
            }
        }
    } catch (e) {}
}

/* 6. Menu mobile plein écran */
window.phV8ToggleMobileMenu = function (forceClose) {
    const ov = document.getElementById('v8-mobile-nav-overlay');
    if (!ov) return;
    const open = forceClose === false ? false : !ov.classList.contains('is-open');
    ov.classList.toggle('is-open', open);
    document.body.style.overflow = open ? 'hidden' : '';
};

function bootV8() {
    if (!prefersReduced && typeof autoAnimate === 'function') {
        const cartList = document.getElementById('ph-cart-items-list');
        if (cartList) try { autoAnimate(cartList, { duration: 180, easing: 'ease-out' }); } catch (e) {}
        document.querySelectorAll('.product-grid').forEach((g) => {
            try { autoAnimate(g, { duration: 180, easing: 'ease-out' }); } catch (e) {}
        });
    }

    syncV8CartUI();
    checkActiveOrderBadge();

    // Observe toute mise à jour du compteur panier ou du wizard
    const badge = document.getElementById('ph-header-cart-count');
    if (badge) {
        new MutationObserver(() => syncV8CartUI()).observe(badge, { childList: true, characterData: true, subtree: true });
    }
    const wizContent = document.getElementById('ph-wiz-content');
    if (wizContent) {
        new MutationObserver(() => syncWizardLiveTicket()).observe(wizContent, { childList: true, subtree: true, attributes: true });
    }
    const wizPrice = document.getElementById('ph-wiz-live-price');
    if (wizPrice) {
        new MutationObserver(() => syncWizardLiveTicket()).observe(wizPrice, { childList: true, characterData: true, subtree: true });
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootV8);
} else {
    bootV8();
}
