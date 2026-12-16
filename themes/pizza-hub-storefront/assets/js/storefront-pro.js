/**
 * Pizza Hub Storefront v7.1.0 — Helper ultra-léger AutoAnimate
 * Zéro parallaxe • Zéro scroll-jacking • Uniquement transitions douces panier & grille filtrée.
 */
import autoAnimate from 'https://cdn.jsdelivr.net/npm/@formkit/auto-animate@0.8.2/+esm';

const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function initStorefrontPro() {
    if (prefersReduced || typeof autoAnimate !== 'function') return;

    const cartList = document.getElementById('ph-cart-items-list');
    if (cartList) {
        try {
            autoAnimate(cartList, { duration: 180, easing: 'ease-out' });
        } catch (e) {}
    }

    document.querySelectorAll('.product-grid').forEach((grid) => {
        try {
            autoAnimate(grid, { duration: 180, easing: 'ease-out' });
        } catch (e) {}
    });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initStorefrontPro);
} else {
    initStorefrontPro();
}
