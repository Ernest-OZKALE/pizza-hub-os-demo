(function () {
    'use strict';

    // Alias de compatibilité pour l'ouverture du tiroir panier
    window.phToggleCart = function () {
        if (typeof window.phOpenCartDrawer === 'function') {
            window.phOpenCartDrawer();
        }
    };

    // Filtrage fluide et scroll vers la section de catégorie
    window.ssFilterCat = function (cslug) {
        document.querySelectorAll('.ss-cat-btn').forEach(function (btn) {
            btn.classList.toggle('is-active', btn.getAttribute('data-cat') === cslug);
        });

        var targetSec = document.getElementById('cat-' + cslug);
        if (targetSec) {
            var offset = 148;
            var pos = targetSec.getBoundingClientRect().top + window.pageYOffset - offset;
            window.scrollTo({ top: pos, behavior: (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) ? 'auto' : 'smooth' });
        }
    };

    // Synchronisation active de la barre de catégories au scroll
    if ('IntersectionObserver' in window) {
        var observer = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                if (entry.isIntersecting) {
                    var cslug = entry.target.getAttribute('data-cat-section');
                    if (cslug) {
                        document.querySelectorAll('.ss-cat-btn').forEach(function (btn) {
                            var active = btn.getAttribute('data-cat') === cslug;
                            btn.classList.toggle('is-active', active);
                        });
                    }
                }
            });
        }, { rootMargin: '-18% 0px -68% 0px' });

        document.querySelectorAll('.ss-cat-section').forEach(function (sec) {
            observer.observe(sec);
        });
    }
})();
